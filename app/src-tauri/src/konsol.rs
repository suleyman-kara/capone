//! Konsol: telefonda `adb shell` komutu çalıştırır, çıktıyı parça parça arayüze akıtır.
//! Aynı anda tek komut çalışır; Durdur ile kesilebilir.

use crate::adb::Adb;
use serde::Serialize;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use tokio::io::AsyncReadExt;

/// Bir komutun arayüze yollayacağı en fazla çıktı; aşılırsa komut durdurulur.
const EN_FAZLA: usize = 2 * 1024 * 1024;

#[derive(Default)]
pub struct Konsol {
    calisiyor: AtomicBool,
    durdur: Mutex<Option<tokio::sync::oneshot::Sender<()>>>,
}

#[derive(Debug, Serialize)]
pub struct Bitis {
    pub kod: Option<i32>,
    pub sure_ms: u64,
    /// "tamam", "durduruldu" ya da "sinir" (çıktı çok uzun)
    pub neden: &'static str,
}

impl Konsol {
    pub fn durdur(&self) {
        if let Some(tx) = self.durdur.lock().unwrap().take() {
            let _ = tx.send(());
        }
    }

    pub async fn calistir(
        &self,
        adb: &Adb,
        seri: &str,
        komut: &str,
        kanal: Channel<String>,
    ) -> Result<Bitis, String> {
        let komut = komut.trim();
        if komut.is_empty() {
            return Err(metin!("Komut boş", "Empty command"));
        }
        if self.calisiyor.swap(true, Ordering::SeqCst) {
            return Err(metin!(
                "Önceki komut hâlâ çalışıyor",
                "The previous command is still running"
            ));
        }
        let (tx, mut rx) = tokio::sync::oneshot::channel();
        *self.durdur.lock().unwrap() = Some(tx);
        let sonuc = calistir_ic(adb, seri, komut, &kanal, &mut rx).await;
        self.durdur.lock().unwrap().take();
        self.calisiyor.store(false, Ordering::SeqCst);
        sonuc
    }
}

async fn calistir_ic(
    adb: &Adb,
    seri: &str,
    komut: &str,
    kanal: &Channel<String>,
    durdur: &mut tokio::sync::oneshot::Receiver<()>,
) -> Result<Bitis, String> {
    let bas = Instant::now();
    // hata çıktısını telefonda birleştir ki sırası korunsun
    let mut c = adb.komut();
    c.args(["-s", seri, "shell", &format!("{komut} 2>&1")])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    let mut cocuk = c
        .spawn()
        .map_err(|e| metin!("adb çalıştırılamadı: {e}", "couldn't run adb: {e}"))?;
    let mut out = cocuk.stdout.take().expect("stdout");
    let mut err = cocuk.stderr.take().expect("stderr");

    let mut parca = [0u8; 16 * 1024];
    let mut bekleyen: Vec<u8> = Vec::new();
    let mut toplam = 0usize;
    let mut neden = "tamam";
    let mut son_gonderim = Instant::now();
    let gonder = |b: &mut Vec<u8>| {
        if !b.is_empty() {
            // yarım kalmış UTF-8 karakterini bir sonraki parçaya bırak
            let kes = match std::str::from_utf8(b) {
                Ok(_) => b.len(),
                Err(e) if e.error_len().is_none() => e.valid_up_to(),
                Err(_) => b.len(),
            };
            let metin = String::from_utf8_lossy(&b[..kes]).replace('\r', "");
            let _ = kanal.send(metin);
            b.drain(..kes);
        }
    };
    loop {
        tokio::select! {
            _ = &mut *durdur => { neden = "durduruldu"; break; }
            n = out.read(&mut parca) => match n {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    toplam += n;
                    bekleyen.extend_from_slice(&parca[..n]);
                    if toplam > EN_FAZLA { neden = "sinir"; break; }
                    if son_gonderim.elapsed() > Duration::from_millis(80) || bekleyen.len() > 64 * 1024 {
                        gonder(&mut bekleyen);
                        son_gonderim = Instant::now();
                    }
                }
            },
            _ = tokio::time::sleep(Duration::from_millis(100)), if !bekleyen.is_empty() => {
                gonder(&mut bekleyen);
                son_gonderim = Instant::now();
            }
        }
    }
    gonder(&mut bekleyen);
    if neden != "tamam" {
        let _ = cocuk.start_kill();
    }
    let durum = cocuk.wait().await.ok();
    // adb'nin kendi hataları (ör. "device offline") stderr'e yazılır
    let mut hata = Vec::new();
    let _ = tokio::time::timeout(Duration::from_millis(300), err.read_to_end(&mut hata)).await;
    let hata = String::from_utf8_lossy(&hata).trim().to_string();
    if !hata.is_empty() {
        let _ = kanal.send(format!("{hata}\n"));
    }
    Ok(Bitis {
        kod: if neden == "tamam" {
            durum.and_then(|d| d.code())
        } else {
            None
        },
        sure_ms: bas.elapsed().as_millis() as u64,
        neden,
    })
}
