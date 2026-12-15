// Capone: telefonu kameraya çeviren masaüstü uygulaması
// Sürüm derlemesinde arkada konsol penceresi açılmasın
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adb;
mod bakim;
mod device;
mod gomulu;
mod kayitlar;
mod konsol;
mod scrcpy;
mod wifi;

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
    aktarim: kayitlar::Aktarim,
    kayit_kok: PathBuf,
    konsol: konsol::Konsol,
}

impl Uygulama {
    fn adb(&self) -> Result<&Adb, String> {
        self.adb.as_ref().ok_or_else(|| {
            "adb.exe bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.".to_string()
        })
    }
    fn secili(&self) -> Result<Cihaz, String> {
        self.izleyici
            .secili()
            .ok_or_else(|| "Telefon bağlı değil".to_string())
    }
}

/// Uygulamayla gelen bir dosyayı bulur: önce paketlenmiş kaynaklarda (resources/...),
/// geliştirme sırasında da çalışan programın üst klasörlerinde app/src-tauri/resources/... altında.
fn kaynak_bul(app: &AppHandle, ad: &str) -> Option<PathBuf> {
    if let Some(k) = gomulu::klasor() {
        let p = k.join(ad);
        if p.exists() {
            return Some(p);
        }
    }
    if let Ok(dir) = app.path().resource_dir() {
        let p = dir.join("resources").join(ad);
        if p.exists() {
            return Some(p);
        }
    }
    let mut d = std::env::current_exe().ok()?.parent()?.to_path_buf();
    for _ in 0..8 {
        for aday in [
            d.join("resources").join(ad),
            d.join("app").join("src-tauri").join("resources").join(ad),
        ] {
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
    let Some(c) = u.izleyici.secili() else {
        return Ok(None);
    };
    device::oku(adb, &c.seri, c.wifi).await.map(Some)
}

// ------------------------------------------------------------------ canlı görüntü

#[tauri::command]
async fn yayin_baslat(
    u: State<'_, Uygulama>,
    kalite: String,
    kanal: Channel<InvokeResponseBody>,
) -> Result<String, String> {
    let adb = u.adb()?;
    let c = u.secili()?;
    let jar = u
        .jar
        .as_ref()
        .ok_or("scrcpy sunucusu bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.")?;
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
    u.adb()?
        .shell(&c.seri, &format!("input keyevent {kod}"))
        .await
        .map(|_| ())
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
    adb.shell(
        &c.seri,
        "input keyevent KEYCODE_WAKEUP; am start -a android.media.action.STILL_IMAGE_CAMERA",
    )
    .await?;
    if kip == "video" {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        adb.shell(&c.seri, "input tap 517 1200").await?;
    }
    Ok(())
}

// ------------------------------------------------------------------ kayıtlar

#[tauri::command]
async fn kayit_listesi(u: State<'_, Uygulama>) -> Result<kayitlar::Liste, String> {
    let c = u.secili()?;
    let l = kayitlar::listele(u.adb()?, &c.seri, &u.kayit_kok).await?;
    Ok(kayitlar::Liste {
        kayitlar: l,
        klasor: u.kayit_kok.display().to_string(),
        pc_bos: kayitlar::disk_bos(&u.kayit_kok),
    })
}

#[tauri::command]
async fn kayit_aktar(
    app: AppHandle,
    u: State<'_, Uygulama>,
    adlar: Option<Vec<String>>,
    sil: bool,
) -> Result<kayitlar::Sonuc, String> {
    let c = u.secili()?;
    u.aktarim
        .aktar(&app, u.adb()?, &c.seri, &u.kayit_kok, adlar, sil)
        .await
}

#[tauri::command]
fn aktarim_iptal(u: State<'_, Uygulama>) {
    u.aktarim.iptal_et();
}

#[tauri::command]
async fn kayit_sil(u: State<'_, Uygulama>, adlar: Vec<String>) -> Result<kayitlar::Sonuc, String> {
    if u.aktarim.suruyor() {
        return Err("Aktarım sürerken silinemez".into());
    }
    let c = u.secili()?;
    kayitlar::aktarilanlari_sil(u.adb()?, &c.seri, &u.kayit_kok, &adlar).await
}

#[tauri::command]
fn klasor_ac(
    u: State<'_, Uygulama>,
    gun: Option<String>,
    ad: Option<String>,
) -> Result<(), String> {
    kayitlar::gezginde_ac(&u.kayit_kok, gun.as_deref(), ad.as_deref())
}

// ------------------------------------------------------------------ Wi-Fi

#[tauri::command]
async fn wifi_hazirla(u: State<'_, Uygulama>) -> Result<wifi::Sonuc, String> {
    let adb = u.adb()?;
    let usb = u
        .izleyici
        .cihazlar
        .lock()
        .unwrap()
        .iter()
        .find(|c| c.hazir() && !c.wifi)
        .cloned();
    let usb = usb.ok_or("Wi-Fi'ye geçmek için telefon USB ile bağlı olmalı")?;
    wifi::hazirla(adb, &usb.seri).await
}

#[tauri::command]
async fn wifi_baglan(u: State<'_, Uygulama>, adres: String) -> Result<(), String> {
    wifi::baglan(u.adb()?, &adres).await
}

#[tauri::command]
async fn wifi_kapat(u: State<'_, Uygulama>) -> Result<String, String> {
    let adb = u.adb()?;
    let liste = u.izleyici.cihazlar.lock().unwrap().clone();
    // yayın Wi-Fi üzerindeyse önce düzgünce kapat
    u.yayin.durdur(adb).await;
    wifi::kapat(adb, &liste).await
}

#[tauri::command]
async fn wifi_ayarlari(u: State<'_, Uygulama>) -> Result<(), String> {
    let c = u.secili()?;
    u.adb()?
        .shell(
            &c.seri,
            "input keyevent KEYCODE_WAKEUP; am start -a android.settings.WIFI_SETTINGS",
        )
        .await
        .map(|_| ())
}

// ------------------------------------------------------------------ bakım

#[tauri::command]
async fn bakim_durumu(u: State<'_, Uygulama>) -> Result<bakim::Durum, String> {
    let c = u.secili()?;
    bakim::durum(u.adb()?, &c.seri).await
}

#[tauri::command]
async fn paket_islem(
    app: AppHandle,
    u: State<'_, Uygulama>,
    paketler: Vec<String>,
    kaldir: bool,
) -> Result<bakim::IslemSonucu, String> {
    let c = u.secili()?;
    bakim::paket_islem(&app, u.adb()?, &c.seri, &paketler, kaldir).await
}

#[tauri::command]
async fn ayarlari_uygula(u: State<'_, Uygulama>, temiz: bool) -> Result<(), String> {
    let c = u.secili()?;
    if temiz && c.wifi {
        return Err("Kamera ayarları Wi-Fi'yi kapatır. Önce telefonu USB ile bağla.".into());
    }
    bakim::ayarlari_uygula(u.adb()?, &c.seri, temiz).await
}

#[tauri::command]
async fn ana_ekrani_sifirla(u: State<'_, Uygulama>) -> Result<(), String> {
    let c = u.secili()?;
    bakim::ana_ekrani_sifirla(u.adb()?, &c.seri).await
}

#[tauri::command]
async fn pil_raporu(u: State<'_, Uygulama>) -> Result<bakim::PilRaporu, String> {
    let c = u.secili()?;
    bakim::pil_raporu(u.adb()?, &c.seri).await
}

#[tauri::command]
async fn pil_sifirla(u: State<'_, Uygulama>) -> Result<(), String> {
    let c = u.secili()?;
    bakim::pil_sifirla(u.adb()?, &c.seri).await
}

#[tauri::command]
async fn yeniden_baslat(u: State<'_, Uygulama>) -> Result<(), String> {
    if u.aktarim.suruyor() {
        return Err("Aktarım sürerken yeniden başlatılamaz".into());
    }
    let adb = u.adb()?;
    let c = u.secili()?;
    u.yayin.durdur(adb).await;
    adb.calistir(Some(&c.seri), &["reboot"], Duration::from_secs(20))
        .await
        .map(|_| ())
}

// ------------------------------------------------------------------ konsol

#[tauri::command]
async fn konsol_calistir(
    u: State<'_, Uygulama>,
    komut: String,
    kanal: Channel<String>,
) -> Result<konsol::Bitis, String> {
    let c = u.secili()?;
    u.konsol.calistir(u.adb()?, &c.seri, &komut, kanal).await
}

#[tauri::command]
fn konsol_durdur(u: State<'_, Uygulama>) {
    u.konsol.durdur();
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
            app.manage(Uygulama {
                adb,
                izleyici,
                yayin: scrcpy::Yayin::default(),
                jar,
                aktarim: kayitlar::Aktarim::default(),
                kayit_kok: kayitlar::kok_klasor(),
                konsol: konsol::Konsol::default(),
            });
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
            kamera_ac,
            kayit_listesi,
            kayit_aktar,
            aktarim_iptal,
            kayit_sil,
            klasor_ac,
            wifi_hazirla,
            wifi_baglan,
            wifi_kapat,
            wifi_ayarlari,
            bakim_durumu,
            paket_islem,
            ayarlari_uygula,
            ana_ekrani_sifirla,
            pil_raporu,
            pil_sifirla,
            yeniden_baslat,
            konsol_calistir,
            konsol_durdur
        ])
        .build(tauri::generate_context!())
        .expect("uygulama başlatılamadı")
        .run(|app, olay| {
            if let tauri::RunEvent::Exit = olay {
                let u = app.state::<Uygulama>();
                if let Some(adb) = &u.adb {
                    tauri::async_runtime::block_on(u.yayin.durdur(adb));
                }
                u.aktarim.iptal_et();
                u.konsol.durdur();
                u.izleyici.durdur();
            }
        });
}

#[cfg(test)]
mod testler {
    #[test]
    fn surum_tek_kaynaktan() {
        // Sürüm Cargo.toml'da; tauri.conf.json aynı değeri taşımalı (release.yml etiketle de karşılaştırır).
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["version"], env!("CARGO_PKG_VERSION"));
    }
}
