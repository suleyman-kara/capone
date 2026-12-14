// Capone: telefonu kameraya çeviren masaüstü uygulaması
// Sürüm derlemesinde arkada konsol penceresi açılmasın
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adb;
mod device;
mod scrcpy;

use adb::{Adb, Cihaz, Izleyici};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

/// Uygulama genelinde paylaşılan durum.
struct Uygulama {
    adb: Option<Adb>,
    izleyici: Arc<Izleyici>,
    yayin: scrcpy::Yayin,
    jar: Option<PathBuf>,
}

impl Uygulama {
    fn adb(&self) -> Result<&Adb, String> {
        self.adb.as_ref().ok_or_else(|| "adb.exe bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.".to_string())
    }
    fn secili(&self) -> Result<Cihaz, String> {
        self.izleyici.secili().ok_or_else(|| "Telefon bağlı değil".to_string())
    }
}

/// Uygulamayla gelen bir dosyayı bulur: önce paketlenmiş kaynaklarda (resources/...),
/// geliştirme sırasında da çalışan programın üst klasörlerinde app/src-tauri/resources/... altında.
fn kaynak_bul(app: &AppHandle, ad: &str) -> Option<PathBuf> {
    if let Ok(dir) = app.path().resource_dir() {
        let p = dir.join("resources").join(ad);
        if p.exists() {
            return Some(p);
        }
    }
    let mut d = std::env::current_exe().ok()?.parent()?.to_path_buf();
    for _ in 0..8 {
        for aday in [d.join("resources").join(ad), d.join("app").join("src-tauri").join("resources").join(ad)] {
            if aday.exists() {
                return Some(aday);
            }
        }
        if !d.pop() {
            break;
        }
    }
    None
}

#[derive(Serialize)]
struct Bilgi {
    surum: String,
    adb_yolu: Option<String>,
    adb_surumu: Option<String>,
    scrcpy: Option<String>,
}

#[tauri::command]
async fn bilgi(u: State<'_, Uygulama>) -> Result<Bilgi, String> {
    let adb_surumu = match &u.adb {
        Some(a) => a
            .calistir(None, &["version"], Duration::from_secs(10))
            .await
            .ok()
            .and_then(|s| s.lines().nth(1).map(|l| l.trim().to_string())),
        None => None,
    };
    Ok(Bilgi {
        surum: env!("CARGO_PKG_VERSION").to_string(),
        adb_yolu: u.adb.as_ref().map(|a| a.yol().display().to_string()),
        adb_surumu,
        scrcpy: u.jar.as_ref().map(|_| scrcpy::SUNUCU_SURUMU.to_string()),
    })
}

#[tauri::command]
fn cihazlar(u: State<'_, Uygulama>) -> Vec<Cihaz> {
    u.izleyici.cihazlar.lock().unwrap().clone()
}

#[tauri::command]
async fn telefon_durumu(u: State<'_, Uygulama>) -> Result<Option<device::TelefonDurumu>, String> {
    let adb = u.adb()?;
    let Some(c) = u.izleyici.secili() else { return Ok(None) };
    device::oku(adb, &c.seri, c.wifi).await.map(Some)
}

// ------------------------------------------------------------------ canlı görüntü

#[tauri::command]
async fn yayin_baslat(u: State<'_, Uygulama>, kalite: String, kanal: Channel<InvokeResponseBody>) -> Result<String, String> {
    let adb = u.adb()?;
    let c = u.secili()?;
    let jar = u.jar.as_ref().ok_or("scrcpy sunucusu bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.")?;
    u.yayin.baslat(adb, &c.seri, jar, &kalite, kanal).await?;
    Ok(c.seri)
}

#[tauri::command]
async fn yayin_durdur(u: State<'_, Uygulama>) -> Result<(), String> {
    u.yayin.durdur(u.adb()?).await;
    Ok(())
}

#[tauri::command]
async fn dokun(u: State<'_, Uygulama>, eylem: u8, x: f64, y: f64) -> Result<(), String> {
    u.yayin.dokun(eylem, x, y).await
}

#[tauri::command]
async fn tus(u: State<'_, Uygulama>, kod: u32) -> Result<(), String> {
    if u.yayin.acik_mi().await {
        return u.yayin.tus(kod).await;
    }
    // yayın kapalıyken de çalışsın
    let c = u.secili()?;
    u.adb()?.shell(&c.seri, &format!("input keyevent {kod}")).await.map(|_| ())
}

#[tauri::command]
async fn ekran_gucu(u: State<'_, Uygulama>, acik: bool) -> Result<(), String> {
    u.yayin.ekran(acik).await
}

/// Kamerayı fotoğraf ya da video modunda açar. Samsung kamera VIDEO_CAMERA intent'ini
/// yok saydığı için video modunda ekrandaki "VIDEO" sekmesine dokunulur (720x1600 dikey düzen).
#[tauri::command]
async fn kamera_ac(u: State<'_, Uygulama>, kip: String) -> Result<(), String> {
    let adb = u.adb()?;
    let c = u.secili()?;
    adb.shell(&c.seri, "input keyevent KEYCODE_WAKEUP; am start -a android.media.action.STILL_IMAGE_CAMERA").await?;
    if kip == "video" {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        adb.shell(&c.seri, "input tap 517 1200").await?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle().clone();
            let adb = Adb::bul(&handle);
            let izleyici = Izleyici::yeni();
            match &adb {
                Some(a) => izleyici.baslat(handle.clone(), a.clone()),
                None => eprintln!("adb.exe bulunamadı"),
            }
            let jar = kaynak_bul(&handle, "scrcpy-server");
            app.manage(Uygulama { adb, izleyici, yayin: scrcpy::Yayin::default(), jar });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bilgi,
            cihazlar,
            telefon_durumu,
            yayin_baslat,
            yayin_durdur,
            dokun,
            tus,
            ekran_gucu,
            kamera_ac
        ])
        .build(tauri::generate_context!())
        .expect("uygulama başlatılamadı")
        .run(|app, olay| {
            if let tauri::RunEvent::Exit = olay {
                let u = app.state::<Uygulama>();
                if let Some(adb) = &u.adb {
                    tauri::async_runtime::block_on(u.yayin.durdur(adb));
                }
                u.izleyici.durdur();
            }
        });
}
