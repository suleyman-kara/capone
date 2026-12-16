//! Canlı görüntü: telefonda scrcpy sunucusunu (v5.1) çalıştırır, video ve kontrol
//! soketlerini açar, video paketlerini arayüze ham bayt olarak iletir.
//!
//! Arayüze giden mesaj biçimi (ilk bayt türü belirtir):
//!   1 = oturum:  [1][genişlik u32][yükseklik u32]
//!   2 = config:  [2][SPS/PPS]
//!   3 = kare:    [3][anahtar kare 0/1][pts u64][H.264 Annex-B]
//!   4 = bitti:   [4][sebep, utf-8]

use crate::adb::Adb;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::ipc::{Channel, InvokeResponseBody};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::tcp::OwnedWriteHalf;
use tokio::net::TcpStream;
use tokio::process::Child;
use tokio::sync::Mutex;

pub const SUNUCU_SURUMU: &str = "5.1";
const CIHAZ_JAR: &str = "/data/local/tmp/scrcpy-server.jar";
const AZAMI_PAKET: usize = 32 * 1024 * 1024;

struct Oturum {
    seri: String,
    port: u16,
    surec: Child,
    kontrol: Arc<Mutex<OwnedWriteHalf>>,
    genislik: Arc<AtomicU32>,
    yukseklik: Arc<AtomicU32>,
    ekran_kapali: AtomicBool,
    okuyucu: tauri::async_runtime::JoinHandle<()>,
}

#[derive(Default)]
pub struct Yayin {
    oturum: Mutex<Option<Oturum>>,
}

impl Yayin {
    pub async fn baslat(
        &self,
        adb: &Adb,
        seri: &str,
        jar: &Path,
        kalite: &str,
        kanal: Channel<InvokeResponseBody>,
    ) -> Result<(), String> {
        self.durdur(adb).await;
        eski_tunelleri_temizle(adb, seri).await;

        // Sunucu dosyasını telefona gönder (boyut farklıysa)
        let yerel = std::fs::metadata(jar)
            .map_err(|e| {
                metin!(
                    "scrcpy sunucusu bulunamadı: {e}",
                    "scrcpy server not found: {e}"
                )
            })?
            .len();
        let uzak = adb
            .shell(seri, &format!("stat -c %s {CIHAZ_JAR} 2>/dev/null"))
            .await
            .unwrap_or_default();
        if uzak.trim() != yerel.to_string() {
            let jar_s = jar.to_string_lossy();
            adb.calistir(
                Some(seri),
                &["push", &jar_s, CIHAZ_JAR],
                Duration::from_secs(60),
            )
            .await?;
        }

        // Tünel: adb boş bir PC portu seçer
        let scid = rastgele_scid();
        let port: u16 = adb
            .calistir(
                Some(seri),
                &[
                    "forward",
                    "tcp:0",
                    &format!("localabstract:scrcpy_{scid:08x}"),
                ],
                Duration::from_secs(10),
            )
            .await?
            .trim()
            .parse()
            .map_err(|_| {
                metin!(
                    "adb forward port döndürmedi",
                    "adb forward didn't return a port"
                )
            })?;

        let (fps, bit_hizi, azami_boyut) = match kalite {
            "dusuk" => (15, 1_500_000, 1024),
            _ => (30, 4_000_000, 0),
        };
        let mut arg = format!(
            "CLASSPATH={CIHAZ_JAR} app_process / com.genymobile.scrcpy.Server {SUNUCU_SURUMU} scid={scid:08x} \
             log_level=warn tunnel_forward=true audio=false control=true send_device_meta=false \
             video_bit_rate={bit_hizi} max_fps={fps} cleanup=true power_off_on_close=false"
        );
        if azami_boyut > 0 {
            arg.push_str(&format!(" max_size={azami_boyut}"));
        }
        let mut c = adb.komut();
        c.args(["-s", seri, "shell", &arg])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .kill_on_drop(true);
        let mut surec = c.spawn().map_err(|e| {
            metin!(
                "scrcpy sunucusu başlatılamadı: {e}",
                "couldn't start the scrcpy server: {e}"
            )
        })?;

        // Video soketi: sunucu hazır olunca 1 baytlık "dummy" gönderir
        let mut video = None;
        for _ in 0..50 {
            match baglan_hazir(port).await {
                Ok(s) => {
                    video = Some(s);
                    break;
                }
                Err(_) => tokio::time::sleep(Duration::from_millis(150)).await,
            }
        }
        let Some(video) = video else {
            let _ = surec.start_kill();
            let _ = adb
                .calistir(
                    Some(seri),
                    &["forward", "--remove", &format!("tcp:{port}")],
                    Duration::from_secs(5),
                )
                .await;
            return Err(metin!(
                "Telefondaki yayın sunucusu başlamadı",
                "The streaming server on the phone didn't start"
            ));
        };
        let kontrol = TcpStream::connect(("127.0.0.1", port))
            .await
            .map_err(|e| format!("kontrol soketi: {e}"))?;
        let _ = kontrol.set_nodelay(true);
        let (mut kontrol_oku, kontrol_yaz) = kontrol.into_split();
        // Cihazdan gelen mesajlar (pano vb.) kullanılmıyor, sadece boşaltılır
        tauri::async_runtime::spawn(async move {
            let mut b = [0u8; 1024];
            while matches!(kontrol_oku.read(&mut b).await, Ok(n) if n > 0) {}
        });

        let genislik = Arc::new(AtomicU32::new(0));
        let yukseklik = Arc::new(AtomicU32::new(0));
        let okuyucu = tauri::async_runtime::spawn(video_dongusu(
            video,
            kanal,
            genislik.clone(),
            yukseklik.clone(),
        ));

        *self.oturum.lock().await = Some(Oturum {
            seri: seri.to_string(),
            port,
            surec,
            kontrol: Arc::new(Mutex::new(kontrol_yaz)),
            genislik,
            yukseklik,
            ekran_kapali: AtomicBool::new(false),
            okuyucu,
        });
        Ok(())
    }

    pub async fn durdur(&self, adb: &Adb) {
        let Some(mut o) = self.oturum.lock().await.take() else {
            return;
        };
        if o.ekran_kapali.load(Ordering::Relaxed) {
            let _ = o.kontrol.lock().await.write_all(&[10, 1]).await; // ekranı geri aç
        }
        o.okuyucu.abort();
        let _ = o.surec.start_kill();
        let _ = adb
            .calistir(
                Some(&o.seri),
                &["forward", "--remove", &format!("tcp:{}", o.port)],
                Duration::from_secs(5),
            )
            .await;
    }

    pub async fn acik_mi(&self) -> bool {
        self.oturum.lock().await.is_some()
    }

    async fn gonder(&self, veri: &[u8]) -> Result<(), String> {
        let kontrol = {
            let g = self.oturum.lock().await;
            g.as_ref()
                .ok_or_else(|| metin!("Canlı görüntü açık değil", "Live view isn't on"))?
                .kontrol
                .clone()
        };
        let mut k = kontrol.lock().await;
        k.write_all(veri).await.map_err(|e| {
            metin!(
                "kontrol mesajı gönderilemedi: {e}",
                "couldn't send the control message: {e}"
            )
        })
    }

    /// eylem: 0 = bas, 1 = bırak, 2 = sürükle. x/y video koordinatlarında.
    pub async fn dokun(&self, eylem: u8, x: f64, y: f64) -> Result<(), String> {
        let (w, h) = {
            let g = self.oturum.lock().await;
            let o = g
                .as_ref()
                .ok_or_else(|| metin!("Canlı görüntü açık değil", "Live view isn't on"))?;
            (
                o.genislik.load(Ordering::Relaxed),
                o.yukseklik.load(Ordering::Relaxed),
            )
        };
        if w == 0 || h == 0 {
            return Err(metin!(
                "Görüntü boyutu henüz bilinmiyor",
                "The screen size isn't known yet"
            ));
        }
        self.gonder(&dokunma_mesaji(eylem, x, y, w as u16, h as u16))
            .await
    }

    pub async fn tus(&self, kod: u32) -> Result<(), String> {
        let mut m = tus_mesaji(0, kod);
        m.extend(tus_mesaji(1, kod));
        self.gonder(&m).await
    }

    pub async fn ekran(&self, acik: bool) -> Result<(), String> {
        if acik {
            self.tus(224).await?; // KEYCODE_WAKEUP
        }
        self.gonder(&[10, acik as u8]).await?;
        if let Some(o) = self.oturum.lock().await.as_ref() {
            o.ekran_kapali.store(!acik, Ordering::Relaxed);
        }
        Ok(())
    }
}

/// Uygulama çökerse ya da zorla kapatılırsa kalan scrcpy tünellerini kaldırır.
async fn eski_tunelleri_temizle(adb: &Adb, seri: &str) {
    let Ok(liste) = adb
        .calistir(None, &["forward", "--list"], Duration::from_secs(5))
        .await
    else {
        return;
    };
    for satir in liste.lines() {
        let mut p = satir.split_whitespace();
        if let (Some(s), Some(yerel), Some(uzak)) = (p.next(), p.next(), p.next()) {
            if s == seri && uzak.starts_with("localabstract:scrcpy_") {
                let _ = adb
                    .calistir(
                        Some(seri),
                        &["forward", "--remove", yerel],
                        Duration::from_secs(5),
                    )
                    .await;
            }
        }
    }
}

fn rastgele_scid() -> u32 {
    let n = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    ((n ^ (n >> 31) ^ std::process::id() as u128) & 0x7fff_ffff) as u32
}

async fn baglan_hazir(port: u16) -> std::io::Result<TcpStream> {
    let mut s = TcpStream::connect(("127.0.0.1", port)).await?;
    let mut b = [0u8; 1];
    match tokio::time::timeout(Duration::from_millis(1500), s.read_exact(&mut b)).await {
        Ok(Ok(_)) => Ok(s),
        Ok(Err(e)) => Err(e),
        Err(_) => Err(std::io::Error::new(
            std::io::ErrorKind::TimedOut,
            "dummy bayt gelmedi",
        )),
    }
}

async fn video_dongusu(
    mut s: TcpStream,
    kanal: Channel<InvokeResponseBody>,
    w: Arc<AtomicU32>,
    h: Arc<AtomicU32>,
) {
    let sonuc: Result<(), String> = async {
        let mut codec = [0u8; 4];
        s.read_exact(&mut codec).await.map_err(|e| e.to_string())?;
        if &codec != b"h264" {
            return Err(format!(
                "beklenmeyen codec: {:?}",
                String::from_utf8_lossy(&codec)
            ));
        }
        loop {
            let mut b = [0u8; 12];
            s.read_exact(&mut b).await.map_err(|e| e.to_string())?;
            if b[0] & 0x80 != 0 {
                // oturum paketi: genişlik, yükseklik
                let gw = u32::from_be_bytes(b[4..8].try_into().unwrap());
                let gh = u32::from_be_bytes(b[8..12].try_into().unwrap());
                w.store(gw, Ordering::Relaxed);
                h.store(gh, Ordering::Relaxed);
                let mut m = vec![1u8];
                m.extend(gw.to_be_bytes());
                m.extend(gh.to_be_bytes());
                if kanal.send(InvokeResponseBody::Raw(m)).is_err() {
                    return Ok(());
                }
                continue;
            }
            let boyut = u32::from_be_bytes(b[8..12].try_into().unwrap()) as usize;
            if boyut > AZAMI_PAKET {
                return Err(metin!(
                    "paket çok büyük: {boyut}",
                    "packet too large: {boyut}"
                ));
            }
            let mut m = Vec::with_capacity(boyut + 10);
            if b[0] & 0x40 != 0 {
                m.push(2);
            } else {
                let pts = u64::from_be_bytes(b[0..8].try_into().unwrap()) & 0x1fff_ffff_ffff_ffff;
                m.push(3);
                m.push((b[0] & 0x20 != 0) as u8);
                m.extend(pts.to_be_bytes());
            }
            let bas = m.len();
            m.resize(bas + boyut, 0);
            s.read_exact(&mut m[bas..])
                .await
                .map_err(|e| e.to_string())?;
            if kanal.send(InvokeResponseBody::Raw(m)).is_err() {
                return Ok(());
            }
        }
    }
    .await;
    let mut son = vec![4u8];
    son.extend(
        sonuc
            .err()
            .unwrap_or_else(|| metin!("kapandı", "closed"))
            .into_bytes(),
    );
    let _ = kanal.send(InvokeResponseBody::Raw(son));
}

fn tus_mesaji(eylem: u8, kod: u32) -> Vec<u8> {
    let mut m = vec![0u8, eylem];
    m.extend(kod.to_be_bytes());
    m.extend(0u32.to_be_bytes()); // tekrar
    m.extend(0u32.to_be_bytes()); // meta
    m
}

fn dokunma_mesaji(eylem: u8, x: f64, y: f64, w: u16, h: u16) -> Vec<u8> {
    let mut m = Vec::with_capacity(32);
    m.push(2);
    m.push(eylem);
    m.extend((-2i64 as u64).to_be_bytes()); // POINTER_ID_GENERIC_FINGER
    m.extend((x.round() as i32).to_be_bytes());
    m.extend((y.round() as i32).to_be_bytes());
    m.extend(w.to_be_bytes());
    m.extend(h.to_be_bytes());
    m.extend((if eylem == 1 { 0u16 } else { 0xffff }).to_be_bytes()); // basınç
    m.extend(0u32.to_be_bytes()); // eylem butonu
    m.extend(0u32.to_be_bytes()); // butonlar
    m
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn sunucu_surumu_araclar_json_ile_ayni() {
        // Telefona giden jar ile istemcinin bildirdiği sürüm aynı olmalı, yoksa sunucu açılmaz.
        let araclar: serde_json::Value =
            serde_json::from_str(include_str!("../../../araclar.json")).unwrap();
        assert_eq!(araclar["scrcpy_server"]["surum"], SUNUCU_SURUMU);
    }

    #[test]
    fn mesaj_boyutlari() {
        // scrcpy testleriyle aynı boyutlar: tuş 14, dokunma 32 bayt
        assert_eq!(tus_mesaji(1, 66).len(), 14);
        assert_eq!(
            tus_mesaji(1, 66),
            vec![0, 1, 0, 0, 0, 0x42, 0, 0, 0, 0, 0, 0, 0, 0]
        );
        let d = dokunma_mesaji(0, 100.0, 200.0, 1080, 1920);
        assert_eq!(d.len(), 32);
        assert_eq!(
            &d[10..22],
            &[0, 0, 0, 0x64, 0, 0, 0, 0xc8, 0x04, 0x38, 0x07, 0x80]
        );
    }
}
