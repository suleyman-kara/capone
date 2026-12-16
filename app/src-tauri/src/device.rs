//! Telefonun anlık durumu: model, batarya, sıcaklık, bağlantılar, boş alan, ekran.

use crate::adb::Adb;
use chrono::{Datelike, NaiveDateTime};
use serde::Serialize;

#[derive(Debug, Default, Serialize)]
pub struct Batarya {
    pub seviye: Option<u8>,
    pub sicaklik: Option<f32>,
    pub sarj_oluyor: bool,
    pub koruma: bool,
}

#[derive(Debug, Default, Serialize)]
pub struct TelefonDurumu {
    pub seri: String,
    pub baglanti: &'static str,
    pub model: Option<String>,
    pub android: Option<String>,
    pub batarya: Batarya,
    pub wifi_acik: bool,
    pub ucak_modu: bool,
    pub ip: Option<String>,
    pub bos_alan: Option<String>,
    pub ekran_acik: Option<bool>,
    pub kayit: Kayit,
    /// Son videonun ortalama yazma hızı (bayt/sn); kalan kayıt süresi tahmini için
    pub video_hizi: Option<f64>,
    /// Boş alanla yaklaşık kaç saniye video çekilebilir
    pub kalan_kayit_sn: Option<u64>,
}

/// Kameranın video kaydı. Telefonun ses servisi CAMCORDER kaynağı için "rec start/stop" olayı
/// tutar; kayıt sürerken son olay "start" (ya da kamera yeni açıldıysa "update") olur. Samsung uzun kayıtları ~37 dakikada bir yeni
/// dosyaya böler (arada ~1,5 sn): bunlar tek oturum sayılır.
#[derive(Debug, Default, Serialize, PartialEq)]
pub struct Kayit {
    pub suruyor: bool,
    /// Oturumun başından beri geçen süre (sn)
    pub sure_sn: Option<u64>,
    /// Oturumdaki dosya sayısı
    pub parca: u32,
}

/// Tek bir `adb shell` çağrısıyla her şeyi okur; her satır "anahtar=değer" biçiminde.
const DURUM_KOMUTU: &str = concat!(
    "echo model=$(getprop ro.product.model); ",
    "echo android=$(getprop ro.build.version.release); ",
    "dumpsys battery | sed -n 's/^  level: /seviye=/p; s/^  temperature: /sicaklik=/p; s/^  status: /durum=/p'; ",
    "echo koruma=$(settings get global protect_battery); ",
    "echo wifi=$(settings get global wifi_on); ",
    "echo ucak=$(settings get global airplane_mode_on); ",
    "echo ip=$(ip -f inet addr show wlan0 2>/dev/null | grep -o 'inet [0-9.]*' | cut -d' ' -f2); ",
    "echo bos=$(df -h /data | tail -1 | awk '{print $4}'); ",
    "echo ekran=$(dumpsys power | grep -m1 -o 'mWakefulness=[A-Za-z]*' | cut -d= -f2); ",
    "echo simdi=$(date '+%Y-%m-%d %H:%M:%S'); echo simdis=$(date +%s); ",
    "dumpsys audio | grep 'src:CAMCORDER' | tail -40 | sed 's/^/kayit=/'; ",
    "echo bosk=$(df /data | tail -1 | awk '{print $4}'); ",
    "for f in $(cd /sdcard/DCIM/Camera 2>/dev/null && ls -t *.mp4 2>/dev/null | head -5); ",
    "do echo son=$(stat -c '%n|%s|%Y' \"/sdcard/DCIM/Camera/$f\"); done; true",
);

/// Bir olay satırının zamanı: "12-15 19:33:20:117 rec start …" (yıl yok, telefonun yerel saati)
fn olay_zamani(satir: &str, simdi: NaiveDateTime) -> Option<NaiveDateTime> {
    let mut p = satir.split_whitespace();
    let tarih = p.next()?;
    let saat = p.next()?;
    let saat = saat.rsplit_once(':').map(|(a, _)| a).unwrap_or(saat);
    let z = NaiveDateTime::parse_from_str(
        &format!("{}-{tarih} {saat}", simdi.year()),
        "%Y-%m-%d %H:%M:%S",
    )
    .ok()?;
    // yılbaşını geçen olaylar geçen yıla aittir
    Some(if z > simdi + chrono::Duration::days(1) {
        z.with_year(simdi.year() - 1)?
    } else {
        z
    })
}

pub fn kayit_ayristir(satirlar: &[&str], simdi: NaiveDateTime) -> Kayit {
    let mut k = Kayit::default();
    let mut oturum: Option<NaiveDateTime> = None;
    let mut son_bitis: Option<NaiveDateTime> = None;
    for s in satirlar {
        let Some(z) = olay_zamani(s, simdi) else {
            continue;
        };
        // kamera yeni açıldığında ilk kayıt "rec start" yerine "rec update" ile görünür
        if s.contains(" rec start ") || (s.contains(" rec update ") && !k.suruyor) {
            let devam = k.suruyor || son_bitis.is_some_and(|b| (z - b).num_seconds() <= 10);
            if devam && oturum.is_some() {
                if !k.suruyor {
                    k.parca += 1;
                }
            } else {
                oturum = Some(z);
                k.parca = 1;
            }
            k.suruyor = true;
        } else if s.contains(" rec stop ") {
            k.suruyor = false;
            son_bitis = Some(z);
        }
    }
    if k.suruyor {
        k.sure_sn = oturum.map(|o| (simdi - o).num_seconds().max(0) as u64);
    } else {
        k.parca = 0;
    }
    k
}

/// "20261215_203344.mp4|2891552633|1797358256" → bayt/sn. Dosya adı kaydın başladığı yerel saat,
/// değişiklik zamanı bittiği an; fark kayıt süresidir. `fark` = telefonun UTC'ye göre saniye farkı.
pub fn video_hizi(son: &str, fark: i64) -> Option<f64> {
    let mut p = son.trim().split('|');
    let ad = p.next()?.rsplit('/').next()?;
    let boyut: f64 = p.next()?.parse().ok()?;
    let bitis: i64 = p.next()?.trim().parse().ok()?;
    let bas = NaiveDateTime::parse_from_str(ad.get(..15)?, "%Y%m%d_%H%M%S")
        .ok()?
        .and_utc()
        .timestamp()
        - fark;
    let sure = bitis - bas;
    // çok kısa videolar güvenilir değil
    (sure >= 30 && boyut > 0.0).then(|| boyut / sure as f64)
}

/// `wifi_on` / `bluetooth_on` değeri açık mı? 1 = açık, 2 = uçak modunda açık;
/// 0 = kapalı, 3 = uçak modu yüzünden kapalı.
pub fn radyo_acik(v: &str) -> bool {
    matches!(v.trim(), "1" | "2")
}

pub fn ayristir(seri: &str, wifi: bool, metin: &str) -> TelefonDurumu {
    let mut d = TelefonDurumu {
        seri: seri.to_string(),
        baglanti: if wifi { "wifi" } else { "usb" },
        ..Default::default()
    };
    let (mut simdi, mut simdis, mut bosk) = (None, None, None);
    let mut sonlar = Vec::new();
    let mut olaylar = Vec::new();
    let dolu = |v: &str| {
        if v.trim().is_empty() || v.trim() == "null" {
            None
        } else {
            Some(v.trim().to_string())
        }
    };
    for satir in metin.lines() {
        let Some((k, v)) = satir.split_once('=') else {
            continue;
        };
        match k.trim() {
            "model" => d.model = dolu(v),
            "android" => d.android = dolu(v),
            "seviye" => d.batarya.seviye = v.trim().parse().ok(),
            "sicaklik" => d.batarya.sicaklik = v.trim().parse::<f32>().ok().map(|t| t / 10.0),
            // BatteryManager.BATTERY_STATUS_CHARGING = 2, FULL = 5
            "durum" => d.batarya.sarj_oluyor = matches!(v.trim(), "2" | "5"),
            "koruma" => d.batarya.koruma = v.trim() == "1",
            "wifi" => d.wifi_acik = radyo_acik(v),
            "ucak" => d.ucak_modu = v.trim() == "1",
            "ip" => d.ip = dolu(v),
            "bos" => d.bos_alan = dolu(v),
            "ekran" => d.ekran_acik = dolu(v).map(|w| w == "Awake"),
            "simdi" => simdi = NaiveDateTime::parse_from_str(v.trim(), "%Y-%m-%d %H:%M:%S").ok(),
            "simdis" => simdis = v.trim().parse::<i64>().ok(),
            "kayit" => olaylar.push(v),
            "bosk" => bosk = v.trim().parse::<u64>().ok(),
            "son" => sonlar.push(v),
            _ => {}
        }
    }
    if let Some(simdi) = simdi {
        d.kayit = kayit_ayristir(&olaylar, simdi);
        // en yeni videolardan kısa olmayan ilki (test videoları tahmini bozmasın)
        if let Some(sn) = simdis {
            d.video_hizi = sonlar
                .iter()
                .find_map(|s| video_hizi(s, simdi.and_utc().timestamp() - sn));
        }
    }
    if let (Some(h), Some(k)) = (d.video_hizi, bosk) {
        d.kalan_kayit_sn = Some((k as f64 * 1024.0 / h) as u64);
    }
    d
}

pub async fn oku(adb: &Adb, seri: &str, wifi: bool) -> Result<TelefonDurumu, String> {
    let metin = adb.shell(seri, DURUM_KOMUTU).await?;
    Ok(ayristir(seri, wifi, &metin))
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn durum_ayristirma() {
        let m = "model=SM-A426B\nandroid=12\nseviye=84\nsicaklik=312\ndurum=2\nkoruma=1\nwifi=0\nucak=1\nip=\nbos=97G\nekran=Asleep\n";
        let d = ayristir("RZ", false, m);
        assert_eq!(d.model.as_deref(), Some("SM-A426B"));
        assert_eq!(d.batarya.seviye, Some(84));
        assert_eq!(d.batarya.sicaklik, Some(31.2));
        assert!(d.batarya.sarj_oluyor && d.batarya.koruma && d.ucak_modu && !d.wifi_acik);
        assert_eq!(d.ip, None);
        assert_eq!(d.ekran_acik, Some(false));
        assert_eq!(d.baglanti, "usb");
        assert_eq!(d.kayit, Kayit::default());
    }

    #[test]
    fn ucak_modunda_wifi() {
        assert!(radyo_acik("1") && radyo_acik("2\n"));
        assert!(!radyo_acik("0") && !radyo_acik("3") && !radyo_acik("null"));
        let d = ayristir("x", true, "wifi=2\nucak=1\n");
        assert!(d.wifi_acik && d.ucak_modu);
    }

    fn z(s: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S").unwrap()
    }

    #[test]
    fn kayit_oturumu() {
        let olay = |t: &str, n: &str| {
            format!("12-15 {t}:117 rec {n} riid:1 uid:10093 session:1 src:CAMCORDER not silenced pack:x")
        };
        // bitmiş oturum
        let l = [olay("19:33:20", "start"), olay("19:56:29", "stop")];
        let l: Vec<&str> = l.iter().map(String::as_str).collect();
        assert_eq!(
            kayit_ayristir(&l, z("2026-12-15 23:00:00")),
            Kayit::default()
        );
        // bölünmüş ve hâlâ süren oturum: ilk başlangıçtan say
        let l = [
            olay("19:13:14", "start"),
            olay("19:26:00", "stop"),
            olay("19:33:20", "start"),
            olay("19:56:29", "stop"),
            olay("19:56:30", "start"),
        ];
        let l: Vec<&str> = l.iter().map(String::as_str).collect();
        let k = kayit_ayristir(&l, z("2026-12-15 20:00:00"));
        assert_eq!(
            k,
            Kayit {
                suruyor: true,
                sure_sn: Some(26 * 60 + 40),
                parca: 2
            }
        );
        // kamera açıldıktan sonraki ilk kayıt "update" ile başlar (gerçek telefon çıktısı)
        let l = ["12-15 23:04:49:610 rec update riid:887 uid:10093 session:1145 src:CAMCORDER not silenced pack:com.sec.android.app.camera"];
        assert_eq!(
            kayit_ayristir(&l, z("2026-12-15 23:04:59")),
            Kayit {
                suruyor: true,
                sure_sn: Some(10),
                parca: 1
            }
        );
        let l = [l[0], "12-15 23:05:01:604 rec stop riid:887 uid:10093 session:1145 src:CAMCORDER not silenced pack:com.sec.android.app.camera"];
        assert!(!kayit_ayristir(&l, z("2026-12-15 23:05:12")).suruyor);
        // yılbaşı
        let l = [olay("23:59:00", "start").replacen("12-15", "12-31", 1)];
        let l: Vec<&str> = l.iter().map(String::as_str).collect();
        assert_eq!(
            kayit_ayristir(&l, z("2027-01-01 00:01:00")).sure_sn,
            Some(120)
        );
    }

    #[test]
    fn hiz_tahmini() {
        // 20:33:44 +03 başladı, 21:10:56 +03 bitti (2232 sn)
        let bitis = z("2026-12-15 18:10:56").and_utc().timestamp();
        let h = video_hizi(&format!("20261215_203344.mp4|2232000000|{bitis}"), 3 * 3600).unwrap();
        assert!((h - 1_000_000.0).abs() < 1.0);
        assert_eq!(
            video_hizi(&format!("20261215_211055.mp4|5000|{bitis}"), 3 * 3600),
            None
        );
    }
}
