//! Bakım: temizlik listesi (paketler.json), paket kaldırma / geri yükleme, pil ayarları,
//! ana ekranı sıfırlama, pil istatistikleri ve batarya sağlığı.
//!
//! Liste telefon.ps1 ile ortak: repo kökündeki paketler.json derleme sırasında exe'ye gömülür.

use crate::adb::Adb;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const LISTE_JSON: &str = include_str!("../../../paketler.json");
const KAMERA: &str = "com.sec.android.app.camera";
const BASLATICI: &str = "com.sec.android.app.launcher";

#[derive(Debug, Clone, Deserialize)]
pub struct Liste {
    pub gruplar: Vec<Grup>,
    pub ayarlar: Vec<Ayar>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Grup {
    pub ad: String,
    #[serde(default)]
    pub ad_en: Option<String>,
    pub paketler: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Ayar {
    pub tablo: String,
    pub anahtar: String,
    pub temiz: String,
    pub varsayilan: String,
    pub aciklama: String,
    #[serde(default)]
    pub aciklama_en: Option<String>,
}

pub fn liste() -> Liste {
    serde_json::from_str(LISTE_JSON).expect("paketler.json okunamadı")
}

fn listede_mi(l: &Liste, paket: &str) -> bool {
    l.gruplar
        .iter()
        .any(|g| g.paketler.iter().any(|p| p == paket))
}

// ------------------------------------------------------------------ durum

#[derive(Debug, Serialize)]
pub struct PaketDurumu {
    pub ad: String,
    /// "kaldirildi" (kullanıcı 0 için kaldırılmış, geri yüklenebilir), "devre_disi" (kaldırılamadığı için
    /// devre dışı bırakılmış), "yuklu" ya da "yok" (bu telefonda hiç yok)
    pub durum: &'static str,
}

#[derive(Debug, Serialize)]
pub struct GrupDurumu {
    pub ad: String,
    pub ad_en: Option<String>,
    pub paketler: Vec<PaketDurumu>,
}

#[derive(Debug, Serialize)]
pub struct AyarDurumu {
    #[serde(flatten)]
    pub ayar: Ayar,
    pub deger: Option<String>,
}

#[derive(Debug, Default, Serialize)]
pub struct Ozel {
    pub ucak: Option<bool>,
    pub wifi: Option<bool>,
    pub bluetooth: Option<bool>,
    pub gece: Option<bool>,
    pub kamera_konum: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct Durum {
    pub gruplar: Vec<GrupDurumu>,
    pub ayarlar: Vec<AyarDurumu>,
    pub ozel: Ozel,
}

/// `pm list packages` çıktısından paket adlarını çıkarır.
fn paket_adlari(metin: &str) -> HashSet<String> {
    metin
        .lines()
        .filter_map(|l| l.trim().strip_prefix("package:"))
        .map(|p| p.split_whitespace().next().unwrap_or("").to_string())
        .filter(|p| !p.is_empty())
        .collect()
}

fn paket_durumu(
    tum: &HashSet<String>,
    yuklu: &HashSet<String>,
    kapali: &HashSet<String>,
    p: &str,
) -> &'static str {
    if yuklu.contains(p) && kapali.contains(p) {
        "devre_disi"
    } else if yuklu.contains(p) {
        "yuklu"
    } else if tum.contains(p) {
        "kaldirildi"
    } else {
        "yok"
    }
}

fn evet(v: Option<&String>, dogru: &str) -> Option<bool> {
    v.map(|s| s == dogru)
}

pub async fn durum(adb: &Adb, seri: &str) -> Result<Durum, String> {
    let l = liste();
    let tum = paket_adlari(&adb.shell(seri, "pm list packages -u").await?);
    let yuklu = paket_adlari(&adb.shell(seri, "pm list packages").await?);
    let kapali = paket_adlari(&adb.shell(seri, "pm list packages -d").await?);

    // tüm ayarları ve özel durumları tek çağrıda oku: her satır "anahtar=değer"
    let mut komut = String::new();
    for a in &l.ayarlar {
        komut += &format!(
            "echo {t}.{k}=$(settings get {t} {k}); ",
            t = a.tablo,
            k = a.anahtar
        );
    }
    komut += "echo ucak=$(settings get global airplane_mode_on); ";
    komut += "echo wifi=$(settings get global wifi_on); ";
    komut += "echo bt=$(settings get global bluetooth_on); ";
    komut += "echo gece=$(cmd uimode night | cut -d' ' -f3); ";
    komut += &format!("echo konum=$(dumpsys package {KAMERA} | grep -m1 -o 'ACCESS_FINE_LOCATION: granted=[a-z]*' | cut -d= -f2)");
    let degerler: HashMap<String, String> = adb
        .shell(seri, &komut)
        .await?
        .lines()
        .filter_map(|s| s.split_once('='))
        .map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))
        .filter(|(_, v)| !v.is_empty() && v != "null")
        .collect();

    Ok(Durum {
        gruplar: l
            .gruplar
            .iter()
            .map(|g| GrupDurumu {
                ad: g.ad.clone(),
                ad_en: g.ad_en.clone(),
                paketler: g
                    .paketler
                    .iter()
                    .map(|p| PaketDurumu {
                        ad: p.clone(),
                        durum: paket_durumu(&tum, &yuklu, &kapali, p),
                    })
                    .collect(),
            })
            .collect(),
        ayarlar: l
            .ayarlar
            .iter()
            .map(|a| AyarDurumu {
                deger: degerler.get(&format!("{}.{}", a.tablo, a.anahtar)).cloned(),
                ayar: a.clone(),
            })
            .collect(),
        ozel: Ozel {
            ucak: evet(degerler.get("ucak"), "1"),
            wifi: degerler.get("wifi").map(|v| crate::device::radyo_acik(v)),
            bluetooth: degerler.get("bt").map(|v| crate::device::radyo_acik(v)),
            gece: evet(degerler.get("gece"), "yes"),
            kamera_konum: evet(degerler.get("konum"), "true"),
        },
    })
}

// ------------------------------------------------------------------ paket işlemleri

#[derive(Debug, Clone, Serialize)]
struct Ilerleme {
    i: usize,
    n: usize,
    paket: String,
}

#[derive(Debug, Default, Serialize)]
pub struct IslemSonucu {
    pub basarili: usize,
    /// Kaldırılamayıp (korumalı sistem paketi) devre dışı bırakılanlar
    pub devre_disi: Vec<String>,
    pub hatalar: Vec<String>,
}

/// Bir paketin işlem sonucu. Zaten kaldırılmış paket için "not installed for 0" döner; bu da
/// istenen sonuç olduğu için başarılı sayılır.
#[derive(Debug, PartialEq)]
enum Sonuc {
    Tamam,
    Hata,
}

fn sonuc_oku(kaldir: bool, cikti: &str) -> Sonuc {
    if kaldir {
        if cikti.contains("Success") || cikti.contains("not installed for 0") {
            Sonuc::Tamam
        } else {
            Sonuc::Hata
        }
    } else if cikti.contains("installed for user") {
        Sonuc::Tamam
    } else {
        Sonuc::Hata
    }
}

/// "@@paket" işaretleriyle ayrılmış toplu çıktıyı paket → çıktı olarak böler.
fn ciktiyi_bol(metin: &str) -> Vec<(String, String)> {
    let mut sonuc: Vec<(String, String)> = Vec::new();
    for satir in metin.lines() {
        if let Some(p) = satir.trim().strip_prefix("@@") {
            sonuc.push((p.to_string(), String::new()));
        } else if let Some((_, c)) = sonuc.last_mut() {
            if !c.is_empty() {
                c.push(' ');
            }
            c.push_str(satir.trim());
        }
    }
    sonuc
}

// Wi-Fi adresi başka bir telefona geçse bile her grubu aynı kabukta doğrula.
fn korumali_paket_betigi(betik: &str) -> String {
    let uyari = metin!(
        "Paket işlemleri yalnızca Samsung Galaxy A42 (SM-A426B) için kullanılabilir.",
        "Package operations are only available on Samsung Galaxy A42 (SM-A426B)."
    );
    format!(
        r#"[ "$(getprop ro.product.model)" = "SM-A426B" ] || {{ echo '{uyari}' >&2; exit 1; }}; {betik}"#
    )
}

/// Paketleri kaldırır (pm uninstall --user 0) ya da geri yükler (install-existing).
/// Yalnızca paketler.json'daki paketlere izin verilir. 8'li gruplar halinde çalışır
/// ve her gruptan sonra "bakim" ilerleme olayı yollar.
pub async fn paket_islem(
    app: &AppHandle,
    adb: &Adb,
    seri: &str,
    paketler: &[String],
    kaldir: bool,
) -> Result<IslemSonucu, String> {
    let l = liste();
    if let Some(p) = paketler.iter().find(|p| !listede_mi(&l, p)) {
        return Err(metin!(
            "{p} temizlik listesinde değil",
            "{p} is not on the cleanup list"
        ));
    }
    let n = paketler.len();
    let mut sonuc = IslemSonucu::default();
    for (gi, grup) in paketler.chunks(8).enumerate() {
        let _ = app.emit(
            "bakim",
            Ilerleme {
                i: gi * 8,
                n,
                paket: grup[0].clone(),
            },
        );
        // sondaki "true": son paketin hata kodu tüm çağrıyı hatalı göstermesin
        let mut betik: String = grup
            .iter()
            .map(|p| {
                if kaldir {
                    format!("echo @@{p}; pm uninstall --user 0 {p} 2>&1; ")
                } else {
                    format!("echo @@{p}; cmd package install-existing --user 0 {p} 2>&1; pm enable --user 0 {p} >/dev/null 2>&1; ")
                }
            })
            .collect();
        betik += "true";
        let betik = korumali_paket_betigi(&betik);
        let cikti = adb
            .calistir(Some(seri), &["shell", &betik], Duration::from_secs(120))
            .await?;
        let bolum = ciktiyi_bol(&cikti);
        for p in grup {
            match bolum.iter().find(|(ad, _)| ad == p) {
                Some((_, c)) if sonuc_oku(kaldir, c) == Sonuc::Tamam => sonuc.basarili += 1,
                Some((_, c)) if !c.is_empty() => sonuc.hatalar.push(format!("{p}: {c}")),
                _ => sonuc
                    .hatalar
                    .push(metin!("{p}: yanıt yok", "{p}: no response")),
            }
        }
    }
    if kaldir && sonuc.basarili > 0 {
        // Samsung bazı korumalı paketleri "Success" dedikten kısa süre sonra geri getirir.
        // Bekleyip tekrar bak; hâlâ yüklü olanları devre dışı bırak.
        tokio::time::sleep(Duration::from_secs(2)).await;
        let yuklu = paket_adlari(&adb.shell(seri, "pm list packages").await?);
        let kalan: Vec<&String> = paketler
            .iter()
            .filter(|p| {
                yuklu.contains(*p)
                    && !sonuc
                        .hatalar
                        .iter()
                        .any(|h| h.starts_with(&format!("{p}:")))
            })
            .collect();
        if !kalan.is_empty() {
            let betik: String = kalan
                .iter()
                .map(|p| format!("echo @@{p}; pm disable-user --user 0 {p} 2>&1; "))
                .collect::<String>()
                + "true";
            let betik = korumali_paket_betigi(&betik);
            let cikti = adb
                .calistir(Some(seri), &["shell", &betik], Duration::from_secs(60))
                .await?;
            let bolum = ciktiyi_bol(&cikti);
            for p in kalan {
                sonuc.basarili -= 1;
                match bolum.iter().find(|(ad, _)| ad == p) {
                    Some((_, c)) if c.contains("new state: disabled") => {
                        sonuc.devre_disi.push(p.clone())
                    }
                    Some((_, c)) => sonuc.hatalar.push(metin!(
                        "{p}: kaldırılamadı, devre dışı da bırakılamadı ({c})",
                        "{p}: couldn't remove or disable it ({c})"
                    )),
                    None => sonuc
                        .hatalar
                        .push(metin!("{p}: kaldırılamadı", "{p}: couldn't remove it")),
                }
            }
        }
    }
    let _ = app.emit(
        "bakim",
        Ilerleme {
            i: n,
            n,
            paket: String::new(),
        },
    );
    Ok(sonuc)
}

// ------------------------------------------------------------------ ayarlar

/// Pil ayarlarını uygular. `temiz`: kamera telefonu ayarları (uçak modu, Wi-Fi/Bluetooth/veri/konum
/// kapalı, karanlık mod, animasyonlar 0.5, titreşim kapalı, kameranın konum izni alınır).
/// Aksi halde Android varsayılanlarına döner.
pub async fn ayarlari_uygula(adb: &Adb, seri: &str, temiz: bool) -> Result<(), String> {
    let l = liste();
    let mut k = String::new();
    for a in &l.ayarlar {
        k += &format!(
            "settings put {} {} {}; ",
            a.tablo,
            a.anahtar,
            if temiz { &a.temiz } else { &a.varsayilan }
        );
    }
    if temiz {
        k += "svc data disable; svc bluetooth disable; svc wifi disable; cmd connectivity airplane-mode enable; cmd uimode night yes; ";
        k += &format!("pm revoke {KAMERA} android.permission.ACCESS_FINE_LOCATION; pm revoke {KAMERA} android.permission.ACCESS_COARSE_LOCATION; ");
    } else {
        k += "cmd connectivity airplane-mode disable; svc wifi enable; svc bluetooth enable; cmd uimode night no; ";
    }
    k += "true";
    adb.calistir(Some(seri), &["shell", &k], Duration::from_secs(60))
        .await
        .map(|_| ())
}

/// Samsung başlatıcısının verisini siler: boş kalan TikTok/Lazada simgeleri gider,
/// ama ana ekran düzeni de varsayılana döner.
pub async fn ana_ekrani_sifirla(adb: &Adb, seri: &str) -> Result<(), String> {
    let c = adb.shell(seri, &format!("pm clear {BASLATICI}")).await?;
    if c.contains("Success") {
        Ok(())
    } else {
        let c = c.trim();
        Err(metin!(
            "Ana ekran sıfırlanamadı: {c}",
            "Couldn't reset the home screen: {c}"
        ))
    }
}

// ------------------------------------------------------------------ pil

#[derive(Debug, Default, Serialize, PartialEq)]
pub struct Kalem {
    pub ad: String,
    pub mah: f64,
    /// Bilinen bir sistem UID'siyse UID'nin kendisi; okunur adı arayüz yazar.
    pub sistem: Option<String>,
}

#[derive(Debug, Default, Serialize)]
pub struct PilRaporu {
    /// saniye
    pub pilde: Option<u64>,
    /// saniye
    pub ekran_kapali: Option<u64>,
    pub bosalma: Option<u32>,
    pub ekran_kapali_bosalma: Option<u32>,
    pub ekran_acik_bosalma: Option<u32>,
    pub kapasite: Option<u32>,
    pub genel: Vec<Kalem>,
    pub uygulamalar: Vec<Kalem>,
    pub saglik: Saglik,
}

#[derive(Debug, Default, Serialize)]
pub struct Saglik {
    pub seviye: Option<u8>,
    pub durum: Option<String>,
    pub voltaj: Option<u32>,
    pub sicaklik: Option<f32>,
    /// Samsung'un tahmini pil sağlığı (ASOC, %)
    pub asoc: Option<u32>,
    pub ogrenilen_min: Option<u32>,
    pub ogrenilen_max: Option<u32>,
}

/// "1h 2m 3s 456ms (12.3%) realtime, …" → 3723 (saniye)
fn sure(v: &str) -> u64 {
    let ilk = v.split(" (").next().unwrap_or(v);
    ilk.split_whitespace()
        .filter_map(|p| {
            let (sayi, birim) = p.split_at(p.find(|c: char| c.is_alphabetic())?);
            let carpan = match birim {
                "d" => 86400,
                "h" => 3600,
                "m" => 60,
                "s" => 1,
                _ => return None,
            };
            Some(sayi.parse::<u64>().ok()? * carpan)
        })
        .sum()
}

fn ilk_sayi<T: std::str::FromStr>(v: &str) -> Option<T> {
    v.trim()
        .split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-'))
        .next()?
        .parse()
        .ok()
}

/// Okunur adı arayüzde bulunan sistem UID'leri (dil.js: "uid.<numara>").
const SISTEM_UIDLER: &[&str] = &[
    "0", "1000", "1001", "1002", "1003", "1013", "1036", "1041", "1046", "1047", "1066", "2000",
];

/// `pm list packages -U` → { "u0a93": "com.sec.android.app.camera", … }
pub fn uid_adlari(metin: &str) -> HashMap<String, String> {
    let mut m: HashMap<String, String> = HashMap::new();
    for l in metin.lines() {
        let Some(geri) = l.trim().strip_prefix("package:") else {
            continue;
        };
        let Some((paket, uid)) = geri.split_once(" uid:") else {
            continue;
        };
        let Ok(uid) = uid.trim().split(',').next().unwrap_or("").parse::<u32>() else {
            continue;
        };
        let anahtar = if uid >= 10000 {
            format!("u0a{}", uid - 10000)
        } else {
            uid.to_string()
        };
        m.entry(anahtar)
            .and_modify(|v| v.push_str(&format!(", {paket}")))
            .or_insert_with(|| paket.to_string());
    }
    m
}

pub fn pil_ayristir(batterystats: &str, uidler: &HashMap<String, String>) -> PilRaporu {
    let mut r = PilRaporu::default();
    let mut blok = false;
    for satir in batterystats.lines() {
        let t = satir.trim();
        if !blok {
            if let Some(v) = t.strip_prefix("Time on battery:") {
                r.pilde.get_or_insert_with(|| sure(v.trim()));
            } else if let Some(v) = t.strip_prefix("Time on battery screen off:") {
                r.ekran_kapali.get_or_insert_with(|| sure(v.trim()));
            } else if let Some(v) = t.strip_prefix("Discharge:") {
                r.bosalma = r.bosalma.or(ilk_sayi(v));
            } else if let Some(v) = t.strip_prefix("Screen off discharge:") {
                r.ekran_kapali_bosalma = r.ekran_kapali_bosalma.or(ilk_sayi(v));
            } else if let Some(v) = t.strip_prefix("Screen on discharge:") {
                r.ekran_acik_bosalma = r.ekran_acik_bosalma.or(ilk_sayi(v));
            } else if let Some(v) = t.strip_prefix("Min learned battery capacity:") {
                r.saglik.ogrenilen_min = r.saglik.ogrenilen_min.or(ilk_sayi(v));
            } else if let Some(v) = t.strip_prefix("Max learned battery capacity:") {
                r.saglik.ogrenilen_max = r.saglik.ogrenilen_max.or(ilk_sayi(v));
            } else if t.starts_with("Estimated power use")
                && r.genel.is_empty()
                && r.uygulamalar.is_empty()
            {
                blok = true;
            }
            continue;
        }
        if t.is_empty() {
            break;
        }
        if let Some(v) = t.strip_prefix("Capacity:") {
            r.kapasite = ilk_sayi(v);
        } else if let Some(v) = t.strip_prefix("UID ") {
            let Some((uid, geri)) = v.split_once(':') else {
                continue;
            };
            let Some(mah) = ilk_sayi::<f64>(geri) else {
                continue;
            };
            let sistem = SISTEM_UIDLER.contains(&uid).then(|| uid.to_string());
            let ad = uidler
                .get(uid)
                .filter(|_| sistem.is_none())
                .cloned()
                .unwrap_or_else(|| format!("UID {uid}"));
            r.uygulamalar.push(Kalem { ad, mah, sistem });
        } else if t != "Global" {
            // "screen: 159 apps: 159 duration: …"
            if let Some((ad, geri)) = t.split_once(": ") {
                if !ad.contains(' ') {
                    if let Some(mah) = ilk_sayi::<f64>(geri) {
                        if mah > 0.0 {
                            r.genel.push(Kalem {
                                ad: ad.to_string(),
                                mah,
                                sistem: None,
                            });
                        }
                    }
                }
            }
        }
    }
    r.genel.sort_by(|a, b| b.mah.total_cmp(&a.mah));
    r.uygulamalar.sort_by(|a, b| b.mah.total_cmp(&a.mah));
    r.uygulamalar.truncate(15);
    r
}

fn saglik_ayristir(dumpsys_battery: &str, s: &mut Saglik) {
    for satir in dumpsys_battery.lines() {
        let Some((k, v)) = satir.trim().split_once(':') else {
            continue;
        };
        match k.trim() {
            "level" => s.seviye = s.seviye.or(ilk_sayi(v)),
            "voltage" => s.voltaj = s.voltaj.or(ilk_sayi(v)),
            "temperature" => s.sicaklik = s.sicaklik.or(ilk_sayi::<f32>(v).map(|t| t / 10.0)),
            "mSavedBatteryAsoc" => s.asoc = s.asoc.or(ilk_sayi(v)),
            "health" if s.durum.is_none() => {
                // BatteryManager.BATTERY_HEALTH_*; arayüz "saglik.<kod>" olarak çevirir
                s.durum = Some(
                    match v.trim() {
                        "2" => "iyi",
                        "3" => "asiri_isinmis",
                        "4" => "olu",
                        "5" => "asiri_voltaj",
                        "6" => "ariza",
                        "7" => "soguk",
                        _ => "bilinmiyor",
                    }
                    .to_string(),
                )
            }
            _ => {}
        }
    }
}

pub async fn pil_raporu(adb: &Adb, seri: &str) -> Result<PilRaporu, String> {
    let bs = adb
        .calistir(
            Some(seri),
            &["shell", "dumpsys batterystats"],
            Duration::from_secs(60),
        )
        .await?;
    let uidler = uid_adlari(&adb.shell(seri, "pm list packages -U").await?);
    let mut r = pil_ayristir(&bs, &uidler);
    saglik_ayristir(&adb.shell(seri, "dumpsys battery").await?, &mut r.saglik);
    Ok(r)
}

pub async fn pil_sifirla(adb: &Adb, seri: &str) -> Result<(), String> {
    adb.shell(seri, "dumpsys batterystats --reset")
        .await
        .map(|_| ())
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn liste_gecerli() {
        let l = liste();
        let toplam: usize = l.gruplar.iter().map(|g| g.paketler.len()).sum();
        assert_eq!(toplam, 132);
        assert_eq!(l.ayarlar.len(), 10);
        assert!(listede_mi(&l, "com.android.egg"));
        assert!(!listede_mi(&l, KAMERA), "kamera asla listede olmamalı");
        // paket adları kabuk komutuna girdiği için yalnızca güvenli karakterler
        for g in &l.gruplar {
            for p in &g.paketler {
                assert!(
                    p.chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_'),
                    "{p}"
                );
            }
        }
        for a in &l.ayarlar {
            for s in [&a.tablo, &a.anahtar, &a.temiz, &a.varsayilan] {
                assert!(
                    s.chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_'),
                    "{s}"
                );
            }
        }
    }

    #[test]
    fn paket_durumlari() {
        let tum = paket_adlari("package:a\npackage:b\npackage:c uid:10001\n");
        let yuklu = paket_adlari("package:a\npackage:b\n");
        let kapali = paket_adlari("package:b\n");
        assert_eq!(paket_durumu(&tum, &yuklu, &kapali, "a"), "yuklu");
        assert_eq!(paket_durumu(&tum, &yuklu, &kapali, "b"), "devre_disi");
        assert_eq!(paket_durumu(&tum, &yuklu, &kapali, "c"), "kaldirildi");
        assert_eq!(paket_durumu(&tum, &yuklu, &kapali, "x"), "yok");
    }

    #[test]
    fn toplu_cikti() {
        let m = "@@com.a\nSuccess\n@@com.b\nFailure [not installed for 0]\n@@com.c\nFailure [DELETE_FAILED_INTERNAL_ERROR]\n";
        let b = ciktiyi_bol(m);
        assert_eq!(b.len(), 3);
        assert_eq!(sonuc_oku(true, &b[0].1), Sonuc::Tamam);
        assert_eq!(sonuc_oku(true, &b[1].1), Sonuc::Tamam);
        assert_eq!(sonuc_oku(true, &b[2].1), Sonuc::Hata);
        assert_eq!(
            sonuc_oku(false, "Package com.android.egg installed for user: 0"),
            Sonuc::Tamam
        );
        assert_eq!(sonuc_oku(false, "Package com.x doesn't exist"), Sonuc::Hata);
    }

    #[test]
    fn pil_ayristirma() {
        let bs = "Statistics since last charge:\n  Min learned battery capacity: 4780 mAh\n  Max learned battery capacity: 4900 mAh\n  Time on battery: 2h 39m 7s 426ms (66.1%) realtime, 1h 28m 53s 322ms (55.9%) uptime\n  Time on battery screen off: 1h 15m 19s 862ms (47.3%) realtime, 5m (3.2%) uptime\n  Discharge: 1220 mAh\n  Screen off discharge: 265 mAh\n  Screen on discharge: 955 mAh\n  Estimated power use (mAh):\n    Capacity: 5000, Typical: 5000, Computed drain: 1220, actual drain: 1100-1250\n    Global\n      screen: 159 apps: 159 duration: 1h 23m 47s 564ms \n      cpu: 188 apps: 188\n      ambient_display: -0.00029778 apps: 0 duration: -67ms \n      camera: 310 apps: 310 duration: 1h 20m 6s 57ms \n    UID u0a93: 492 ( screen=156 cpu=10.2 camera=308 ) \n    UID 1047: 74.6 ( cpu=74.6 ) \n    UID u0a40218: 1.44 ( cpu=1.44 ) \n\n  Daily stats:\n    UID 1: 99 ( cpu=99 )\n";
        let u =
            uid_adlari("package:com.sec.android.app.camera uid:10093\npackage:com.x uid:1000\n");
        let r = pil_ayristir(bs, &u);
        assert_eq!(r.pilde, Some(2 * 3600 + 39 * 60 + 7));
        assert_eq!(r.ekran_kapali, Some(3600 + 15 * 60 + 19));
        assert_eq!(
            (r.bosalma, r.ekran_kapali_bosalma, r.ekran_acik_bosalma),
            (Some(1220), Some(265), Some(955))
        );
        assert_eq!(r.kapasite, Some(5000));
        assert_eq!(
            (r.saglik.ogrenilen_min, r.saglik.ogrenilen_max),
            (Some(4780), Some(4900))
        );
        assert_eq!(
            r.genel.iter().map(|k| k.ad.as_str()).collect::<Vec<_>>(),
            ["camera", "cpu", "screen"]
        );
        assert_eq!(r.uygulamalar.len(), 3);
        assert_eq!(
            r.uygulamalar[0],
            Kalem {
                ad: "com.sec.android.app.camera".into(),
                mah: 492.0,
                sistem: None
            }
        );
        assert_eq!(r.uygulamalar[1].sistem.as_deref(), Some("1047"));
        assert_eq!(r.uygulamalar[2].ad, "UID u0a40218");
    }

    #[test]
    fn saglik() {
        let mut s = Saglik::default();
        saglik_ayristir("Current Battery Service state:\n  level: 84\n  health: 2\n  voltage: 4123\n  temperature: 312\n  mSavedBatteryAsoc: 97\n", &mut s);
        assert_eq!(
            (s.seviye, s.voltaj, s.asoc),
            (Some(84), Some(4123), Some(97))
        );
        assert_eq!(s.sicaklik, Some(31.2));
        assert_eq!(s.durum.as_deref(), Some("iyi"));
        assert_eq!(sure("0ms (0.0%)"), 0);
        assert_eq!(sure("1d 2h 3m 4s 5ms"), 93784);
    }
}
