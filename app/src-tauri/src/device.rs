//! Telefonun anlık durumu: model, batarya, sıcaklık, bağlantılar, boş alan, ekran.

use crate::adb::Adb;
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
    "echo ekran=$(dumpsys power | grep -m1 -o 'mWakefulness=[A-Za-z]*' | cut -d= -f2)",
);

pub fn ayristir(seri: &str, wifi: bool, metin: &str) -> TelefonDurumu {
    let mut d = TelefonDurumu { seri: seri.to_string(), baglanti: if wifi { "wifi" } else { "usb" }, ..Default::default() };
    let dolu = |v: &str| if v.trim().is_empty() || v.trim() == "null" { None } else { Some(v.trim().to_string()) };
    for satir in metin.lines() {
        let Some((k, v)) = satir.split_once('=') else { continue };
        match k.trim() {
            "model" => d.model = dolu(v),
            "android" => d.android = dolu(v),
            "seviye" => d.batarya.seviye = v.trim().parse().ok(),
            "sicaklik" => d.batarya.sicaklik = v.trim().parse::<f32>().ok().map(|t| t / 10.0),
            // BatteryManager.BATTERY_STATUS_CHARGING = 2, FULL = 5
            "durum" => d.batarya.sarj_oluyor = matches!(v.trim(), "2" | "5"),
            "koruma" => d.batarya.koruma = v.trim() == "1",
            "wifi" => d.wifi_acik = v.trim() == "1",
            "ucak" => d.ucak_modu = v.trim() == "1",
            "ip" => d.ip = dolu(v),
            "bos" => d.bos_alan = dolu(v),
            "ekran" => d.ekran_acik = dolu(v).map(|w| w == "Awake"),
            _ => {}
        }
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
    }
}
