// Capone: telefonu kameraya çeviren masaüstü uygulaması
// Sürüm derlemesinde arkada konsol penceresi açılmasın
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// metin! makrosu diğer modüllerde de kullanılsın diye ilk sırada
#[macro_use]
mod dil;
mod adb;
mod bakim;
mod device;
mod gomulu;
mod kayitlar;
mod konsol;
mod scrcpy;
mod wifi;

use adb::{Adb, Cihaz, Izleyici};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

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
            metin!(
                "adb.exe bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.",
                "adb.exe not found. Run '.\\telefon.ps1 Kurulum' in the repo root."
            )
        })
    }
    fn secili(&self) -> Result<Cihaz, String> {
        self.izleyici
            .secili()
            .ok_or_else(|| metin!("Telefon bağlı değil", "Phone not connected"))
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

/// Arayüz dili değişince çağrılır: Rust'ın ürettiği mesajlar da o dilde olsun.
#[tauri::command]
fn dil_ayarla(dil: String) {
    dil::ayarla(&dil);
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
    let jar = u.jar.as_ref().ok_or_else(|| {
        metin!(
            "scrcpy sunucusu bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.",
            "scrcpy server not found. Run '.\\telefon.ps1 Kurulum' in the repo root."
        )
    })?;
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

/// Galaxy A42'nin 720×1600 dikey düzenindeki VIDEO sekmesini ekran boyutuna ölçekler.
fn video_noktasi(cikti: &str) -> Option<(u32, u32)> {
    let boyut = |etiket: &str| {
        cikti
            .lines()
            .find_map(|satir| satir.trim().strip_prefix(etiket))
    };
    // Android'de kullanıcı çözünürlüğü değiştirdiyse dokunma bu boyuta göre çalışır.
    let etkin = boyut("Override size:").or_else(|| boyut("Physical size:"))?;
    let (en, boy) = etkin.trim().split_once('x')?;
    let en = en.trim().parse::<u32>().ok()?;
    let boy = boy.trim().parse::<u32>().ok()?;
    if en == 0 || boy == 0 {
        return None;
    }
    let x = (f64::from(en) * 517.0 / 720.0).round() as u32;
    let y = (f64::from(boy) * 1200.0 / 1600.0).round() as u32;
    Some((x.min(en - 1), y.min(boy - 1)))
}

/// Kamerayı fotoğraf ya da video modunda açar. Samsung kamera VIDEO_CAMERA intent'ini
/// yok saydığı için video modunda ekrandaki "VIDEO" sekmesine dokunulur.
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
        let boyut = adb.shell(&c.seri, "wm size").await?;
        let (x, y) = video_noktasi(&boyut).ok_or_else(|| {
            metin!(
                "Ekran boyutu okunamadı. Video sekmesine dokunulmadı.",
                "Couldn't read the screen size. The Video tab wasn't tapped."
            )
        })?;
        adb.shell(&c.seri, &format!("input tap {x} {y}")).await?;
    }
    Ok(())
}

// ------------------------------------------------------------------ ayrı görüntü penceresi

/// Telefon ekranını kendi penceresinde gösteren pencerenin etiketi. Aynı index.html açılır;
/// arayüz bu etiketi görünce yalnızca görüntü kipine geçer.
const GORUNTU: &str = "goruntu";

/// Pencerenin kayıtlı konumu ve iç boyutu (fiziksel piksel).
#[derive(Deserialize, Clone, Copy, Debug)]
struct Konum {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
}

/// Kayıtlı pencere bir ekranla en az 60x60 px kesişiyor mu? (ekran sökülmüşse pencere kaybolmasın)
fn ekranda_mi(k: &Konum, ekranlar: &[(i32, i32, u32, u32)]) -> bool {
    const PAY: i64 = 60;
    ekranlar.iter().any(|&(ex, ey, ew, eh)| {
        let gen =
            (k.x as i64 + k.w as i64).min(ex as i64 + ew as i64) - (k.x as i64).max(ex as i64);
        let yuk =
            (k.y as i64 + k.h as i64).min(ey as i64 + eh as i64) - (k.y as i64).max(ey as i64);
        gen >= PAY && yuk >= PAY
    })
}

#[tauri::command]
async fn goruntu_penceresi_ac(
    app: AppHandle,
    konum: Option<Konum>,
    ustte: bool,
) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(GORUNTU) {
        let _ = w.unminimize();
        return w.set_focus().map_err(|e| e.to_string());
    }
    let w = WebviewWindowBuilder::new(&app, GORUNTU, WebviewUrl::App("index.html".into()))
        .title(metin!("Capone · Görüntü", "Capone · Screen"))
        .decorations(false)
        .shadow(true)
        .inner_size(351.0, 780.0)
        .min_inner_size(150.0, 240.0)
        .always_on_top(ustte)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .visible(false)
        .build()
        .map_err(|e| {
            metin!(
                "görüntü penceresi açılamadı: {e}",
                "couldn't open the screen window: {e}"
            )
        })?;
    let ekranlar: Vec<_> = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            let (p, s) = (m.position(), m.size());
            (p.x, p.y, s.width, s.height)
        })
        .collect();
    match konum.filter(|k| k.w >= 100 && k.h >= 100 && ekranda_mi(k, &ekranlar)) {
        Some(k) => {
            let _ = w.set_size(tauri::PhysicalSize::new(k.w, k.h));
            let _ = w.set_position(tauri::PhysicalPosition::new(k.x, k.y));
        }
        None => {
            let _ = w.center();
        }
    }
    w.show().map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(())
}

#[tauri::command]
fn goruntu_penceresi_kapat(app: AppHandle) {
    if let Some(w) = app.get_webview_window(GORUNTU) {
        let _ = w.close();
    }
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
        return Err(metin!(
            "Aktarım sürerken silinemez",
            "Can't delete while a transfer is running"
        ));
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
    let usb = usb.ok_or_else(|| {
        metin!(
            "Wi-Fi'ye geçmek için telefon USB ile bağlı olmalı",
            "The phone must be on USB to switch to Wi-Fi"
        )
    })?;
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
        return Err(metin!(
            "Kamera ayarları Wi-Fi'yi kapatır. Önce telefonu USB ile bağla.",
            "Camera settings turn off Wi-Fi. Connect the phone with USB first."
        ));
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
        return Err(metin!(
            "Aktarım sürerken yeniden başlatılamaz",
            "Can't restart while a transfer is running"
        ));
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
        .on_window_event(|w, olay| match (w.label(), olay) {
            // ayrı pencere kapandı: görüntü ana pencereye dönsün
            (GORUNTU, WindowEvent::Destroyed) => {
                let _ = w.app_handle().emit_to("main", "goruntu_kapandi", ());
            }
            // ana pencere kapanırken ayrı pencere de kapansın (yoksa uygulama açık kalır)
            ("main", WindowEvent::CloseRequested { .. }) => {
                if let Some(g) = w.app_handle().get_webview_window(GORUNTU) {
                    let _ = g.destroy();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            dil_ayarla,
            bilgi,
            cihazlar,
            telefon_durumu,
            yayin_baslat,
            yayin_durdur,
            dokun,
            tus,
            ekran_gucu,
            kamera_ac,
            goruntu_penceresi_ac,
            goruntu_penceresi_kapat,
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
    use super::{ekranda_mi, video_noktasi, Konum};

    #[test]
    fn video_noktasi_olceklenir() {
        assert_eq!(video_noktasi("Physical size: 720x1600"), Some((517, 1200)));
        assert_eq!(video_noktasi("Physical size: 1080x1920"), Some((776, 1440)));
        assert_eq!(
            video_noktasi("Physical size: 1440x3200\r\nOverride size: 1080x2400\r\n"),
            Some((776, 1800))
        );
    }

    #[test]
    fn gecersiz_boyutta_video_noktasi_yok() {
        for cikti in [
            "",
            "Physical size: 0x1600",
            "Physical size: 720x0",
            "Physical size: 720x1600\nOverride size: ?",
        ] {
            assert_eq!(video_noktasi(cikti), None);
        }
    }

    #[test]
    fn kayitli_pencere_ekranda_mi() {
        let ekranlar = [(0, 0, 1920, 1080), (1920, 0, 2560, 1440)];
        let k = |x, y| Konum {
            x,
            y,
            w: 400,
            h: 800,
        };
        assert!(ekranda_mi(&k(100, 100), &ekranlar));
        assert!(ekranda_mi(&k(3000, 200), &ekranlar)); // ikinci ekran
        assert!(ekranda_mi(&k(-340, 100), &ekranlar)); // 60 px görünüyor
        assert!(!ekranda_mi(&k(-350, 100), &ekranlar)); // yalnız 50 px
        assert!(!ekranda_mi(&k(5000, 100), &ekranlar)); // sökülmüş ekran
        assert!(!ekranda_mi(&k(100, 100), &[]));
    }

    #[test]
    fn surum_tek_kaynaktan() {
        // Sürüm Cargo.toml'da; tauri.conf.json aynı değeri taşımalı (release.yml etiketle de karşılaştırır).
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["version"], env!("CARGO_PKG_VERSION"));
    }
}
