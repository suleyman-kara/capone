//! Sürüm derlemesine gömülü araçlar (adb ve scrcpy sunucusu). İlk açılışta
//! %LOCALAPPDATA%\Capone\araclar\<sürüm> altına çıkarılır; sonraki açılışlarda boyutları
//! tutuyorsa olduğu gibi kullanılır.

use std::path::PathBuf;

#[cfg(gomulu)]
const DOSYALAR: [(&str, &[u8]); 4] = [
    ("adb.exe", include_bytes!(env!("CAPONE_ADB"))),
    ("AdbWinApi.dll", include_bytes!(env!("CAPONE_ADBWINAPI"))),
    (
        "AdbWinUsbApi.dll",
        include_bytes!(env!("CAPONE_ADBWINUSBAPI")),
    ),
    ("scrcpy-server", include_bytes!(env!("CAPONE_SCRCPY"))),
];

/// Araçların çıkarıldığı klasör; gömülü araç yoksa ya da çıkarılamadıysa None.
#[cfg(gomulu)]
pub fn klasor() -> Option<PathBuf> {
    use std::sync::OnceLock;
    static KLASOR: OnceLock<Option<PathBuf>> = OnceLock::new();
    KLASOR
        .get_or_init(|| {
            let toplam: usize = DOSYALAR.iter().map(|(_, b)| b.len()).sum();
            let k = PathBuf::from(std::env::var_os("LOCALAPPDATA")?)
                .join("Capone")
                .join("araclar")
                .join(format!("{}-{toplam}", env!("CARGO_PKG_VERSION")));
            std::fs::create_dir_all(&k).ok()?;
            for (ad, veri) in DOSYALAR {
                let hedef = k.join(ad);
                if std::fs::metadata(&hedef)
                    .map(|m| m.len() == veri.len() as u64)
                    .unwrap_or(false)
                {
                    continue;
                }
                // önce geçici dosyaya yaz, sonra yerine koy: yarım dosya kalmasın
                let gecici = k.join(format!("{ad}.part"));
                std::fs::write(&gecici, veri).ok()?;
                std::fs::rename(&gecici, &hedef).ok()?;
            }
            Some(k)
        })
        .clone()
}

#[cfg(not(gomulu))]
pub fn klasor() -> Option<PathBuf> {
    None
}
