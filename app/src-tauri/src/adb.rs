//! adb.exe sarmalayıcısı: komut çalıştırma, cihaz listesi ve takılıp çıkarılmayı izleme.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::AsyncReadExt;
use tokio::process::{Child, Command};

/// Windows'ta alt süreçler için konsol penceresi açılmasın.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Cihaz {
    pub seri: String,
    /// "device", "unauthorized", "offline", "no permissions" …
    pub durum: String,
    /// Wi-Fi (ip:port) bağlantısı mı?
    pub wifi: bool,
}

impl Cihaz {
    pub fn hazir(&self) -> bool {
        self.durum == "device"
    }
}

#[derive(Clone)]
pub struct Adb {
    yol: PathBuf,
}

impl Adb {
    /// adb.exe'yi bul: önce exe'ye gömülü kopya, sonra uygulamayla paketlenen kopya, sonra (geliştirme sırasında)
    /// çalışan programın üst klasörlerindeki `platform-tools/adb.exe`.
    pub fn bul(app: &AppHandle) -> Option<Self> {
        // tek exe: sürüm derlemesine gömülü kopya
        if let Some(k) = crate::gomulu::klasor() {
            return Some(Self {
                yol: k.join("adb.exe"),
            });
        }
        if let Ok(dir) = app.path().resource_dir() {
            let p = dir.join("resources").join("platform-tools").join("adb.exe");
            if p.exists() {
                return Some(Self { yol: p });
            }
        }
        let mut d = std::env::current_exe().ok()?.parent()?.to_path_buf();
        for _ in 0..8 {
            let p = d.join("platform-tools").join("adb.exe");
            if p.exists() {
                return Some(Self { yol: p });
            }
            if !d.pop() {
                break;
            }
        }
        None
    }

    pub fn yol(&self) -> &Path {
        &self.yol
    }

    pub fn komut(&self) -> Command {
        let mut c = Command::new(&self.yol);
        #[cfg(windows)]
        c.creation_flags(CREATE_NO_WINDOW);
        c.stdin(Stdio::null());
        c
    }

    /// adb'yi verilen argümanlarla çalıştırır, stdout'u döndürür (\r temizlenmiş).
    pub async fn calistir(
        &self,
        seri: Option<&str>,
        args: &[&str],
        sure: Duration,
    ) -> Result<String, String> {
        let mut c = self.komut();
        if let Some(s) = seri {
            c.args(["-s", s]);
        }
        c.args(args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        let cikti = tokio::time::timeout(sure, c.output())
            .await
            .map_err(|_| {
                let a = args.first().unwrap_or(&"");
                metin!("adb {a} zaman aşımına uğradı", "adb {a} timed out")
            })?
            .map_err(|e| metin!("adb çalıştırılamadı: {e}", "couldn't run adb: {e}"))?;
        let out = String::from_utf8_lossy(&cikti.stdout).replace('\r', "");
        if !cikti.status.success() {
            let err = String::from_utf8_lossy(&cikti.stderr).replace('\r', "");
            return Err(format!(
                "{}{}",
                err.trim(),
                if out.trim().is_empty() {
                    String::new()
                } else {
                    format!(" {}", out.trim())
                }
            ));
        }
        Ok(out)
    }

    pub async fn shell(&self, seri: &str, komut: &str) -> Result<String, String> {
        self.calistir(Some(seri), &["shell", komut], Duration::from_secs(20))
            .await
    }
}

/// `adb track-devices` çıktısını ayrıştırır. Her blok 4 haneli onaltılık uzunlukla başlar,
/// ardından "seri\tdurum\n" satırları gelir. Tamamlanmış blokları buffer'dan çıkarır.
fn bloklari_ayristir(buf: &mut Vec<u8>) -> Option<Vec<Cihaz>> {
    let mut son = None;
    loop {
        if buf.len() < 4 {
            break;
        }
        let uzunluk = std::str::from_utf8(&buf[..4])
            .ok()
            .and_then(|h| usize::from_str_radix(h, 16).ok());
        let Some(uzunluk) = uzunluk else {
            // senkron kaybı: bir sonraki satıra atla
            match buf.iter().position(|&b| b == b'\n') {
                Some(i) => {
                    buf.drain(..=i);
                    continue;
                }
                None => {
                    buf.clear();
                    break;
                }
            }
        };
        if buf.len() < 4 + uzunluk {
            break;
        }
        let govde: Vec<u8> = buf.drain(..4 + uzunluk).skip(4).collect();
        let metin = String::from_utf8_lossy(&govde);
        let liste = metin
            .lines()
            .filter_map(|l| {
                let (seri, durum) = l.split_once('\t')?;
                Some(Cihaz {
                    seri: seri.to_string(),
                    durum: durum.trim().to_string(),
                    wifi: seri.contains(':'),
                })
            })
            .collect();
        son = Some(liste);
    }
    son
}

/// Cihaz izleyici: arka planda `adb track-devices` çalıştırır, her değişiklikte
/// listeyi günceller ve arayüze "cihazlar" olayını yollar. adb kapanırsa yeniden başlatır.
pub struct Izleyici {
    pub cihazlar: Mutex<Vec<Cihaz>>,
    surec: Mutex<Option<Child>>,
}

impl Izleyici {
    pub fn yeni() -> Arc<Self> {
        Arc::new(Self {
            cihazlar: Mutex::new(Vec::new()),
            surec: Mutex::new(None),
        })
    }

    pub fn baslat(self: &Arc<Self>, app: AppHandle, adb: Adb) {
        let me = self.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                let mut c = adb.komut();
                c.arg("track-devices")
                    .stdout(Stdio::piped())
                    .stderr(Stdio::null())
                    .kill_on_drop(true);
                match c.spawn() {
                    Ok(mut child) => {
                        let mut stdout = child.stdout.take().expect("stdout");
                        *me.surec.lock().unwrap() = Some(child);
                        let mut buf = Vec::new();
                        let mut parca = [0u8; 4096];
                        loop {
                            match stdout.read(&mut parca).await {
                                Ok(0) | Err(_) => break,
                                Ok(n) => {
                                    buf.extend(parca[..n].iter().filter(|&&b| b != b'\r'));
                                    if let Some(liste) = bloklari_ayristir(&mut buf) {
                                        me.guncelle(&app, liste);
                                    }
                                }
                            }
                        }
                        me.surec.lock().unwrap().take();
                    }
                    Err(e) => eprintln!("track-devices başlatılamadı: {e}"),
                }
                // adb sunucusu kapandı ya da yeniden başlatıldı: liste artık bilinmiyor
                me.guncelle(&app, Vec::new());
                tokio::time::sleep(Duration::from_secs(1)).await;
            }
        });
    }

    fn guncelle(&self, app: &AppHandle, liste: Vec<Cihaz>) {
        let mut mevcut = self.cihazlar.lock().unwrap();
        if *mevcut != liste {
            *mevcut = liste.clone();
            let _ = app.emit("cihazlar", &liste);
        }
    }

    /// Kullanılacak cihaz: hazır USB bağlantısı varsa o, yoksa hazır Wi-Fi bağlantısı.
    pub fn secili(&self) -> Option<Cihaz> {
        let l = self.cihazlar.lock().unwrap();
        l.iter()
            .find(|c| c.hazir() && !c.wifi)
            .or_else(|| l.iter().find(|c| c.hazir() && c.wifi))
            .cloned()
    }

    pub fn durdur(&self) {
        if let Some(mut c) = self.surec.lock().unwrap().take() {
            let _ = c.start_kill();
        }
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn blok_ayristirma() {
        let mut buf = b"0013ABCD1234XYZ\tdevice\n0000".to_vec();
        let l = bloklari_ayristir(&mut buf).unwrap();
        assert!(l.is_empty(), "son blok boş liste olmalı");
        let mut buf = b"0013ABCD1234XYZ\tdevice\n001e192.168.1.5:5555\tunauthorized\n".to_vec();
        let l = bloklari_ayristir(&mut buf).unwrap();
        assert_eq!(
            l,
            vec![Cihaz {
                seri: "192.168.1.5:5555".into(),
                durum: "unauthorized".into(),
                wifi: true
            }]
        );
        let mut buf = b"0013RZCR10".to_vec();
        assert!(bloklari_ayristir(&mut buf).is_none());
        assert_eq!(buf.len(), 10);
    }
}
