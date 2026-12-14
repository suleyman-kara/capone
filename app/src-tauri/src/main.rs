// Capone: telefonu kameraya çeviren masaüstü uygulaması
// Sürüm derlemesinde arkada konsol penceresi açılmasın
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adb;
mod device;

use adb::{Adb, Cihaz, Izleyici};
use serde::Serialize;
use std::sync::Arc;
use std::time::Duration;
use tauri::{Manager, State};

/// Uygulama genelinde paylaşılan durum.
struct Uygulama {
    adb: Option<Adb>,
    izleyici: Arc<Izleyici>,
}

impl Uygulama {
    fn adb(&self) -> Result<&Adb, String> {
        self.adb.as_ref().ok_or_else(|| "adb.exe bulunamadı. Repo kökünde '.\\telefon.ps1 Kurulum' çalıştır.".to_string())
    }
}

#[derive(Serialize)]
struct Bilgi {
    surum: String,
    adb_yolu: Option<String>,
    adb_surumu: Option<String>,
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
            app.manage(Uygulama { adb, izleyici });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![bilgi, cihazlar, telefon_durumu])
        .build(tauri::generate_context!())
        .expect("uygulama başlatılamadı")
        .run(|app, olay| {
            if let tauri::RunEvent::Exit = olay {
                app.state::<Uygulama>().izleyici.durdur();
            }
        });
}
