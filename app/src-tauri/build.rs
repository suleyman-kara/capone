//! Sürüm derlemesinde adb (exe + iki dll) ve scrcpy sunucusu exe'nin içine gömülür; böylece
//! Capone tek dosya olarak her bilgisayarda çalışır. Dosyalar bulunamazsa (ya da hata ayıklama
//! derlemesinde) gömülmez, uygulama onları çalışma anında repo içinde arar.
use std::path::{Path, PathBuf};

fn main() {
    println!("cargo:rustc-check-cfg=cfg(gomulu)");
    println!("cargo:rerun-if-env-changed=PROFILE");
    let surum = std::env::var("PROFILE")
        .map(|p| p == "release")
        .unwrap_or(false);
    let kok = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let repo = kok.join("..").join("..");
    let dosyalar = [
        ("CAPONE_ADB", repo.join("platform-tools").join("adb.exe")),
        (
            "CAPONE_ADBWINAPI",
            repo.join("platform-tools").join("AdbWinApi.dll"),
        ),
        (
            "CAPONE_ADBWINUSBAPI",
            repo.join("platform-tools").join("AdbWinUsbApi.dll"),
        ),
        ("CAPONE_SCRCPY", kok.join("resources").join("scrcpy-server")),
    ];
    let hepsi_var = dosyalar.iter().all(|(_, p)| p.exists());
    if surum && hepsi_var {
        for (ad, yol) in &dosyalar {
            println!("cargo:rerun-if-changed={}", yol.display());
            println!("cargo:rustc-env={ad}={}", mutlak(yol).display());
        }
        println!("cargo:rustc-cfg=gomulu");
    } else if surum {
        println!("cargo:warning=adb ya da scrcpy-server bulunamadı: exe bunlar gömülmeden derleniyor ('.\\telefon.ps1 Kurulum')");
    }
    tauri_build::build()
}

fn mutlak(p: &Path) -> PathBuf {
    p.canonicalize().unwrap_or_else(|_| p.to_path_buf())
}
