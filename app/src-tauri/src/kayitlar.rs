//! Telefondaki kayıtlar (DCIM/Camera): listeleme, PC'ye aktarma ve doğrulanmış silme.
//!
//! Güvenlik kuralı: telefondan bir dosya ancak PC'deki kopyası aynı boyutta olduğu
//! burada (Rust tarafında) doğrulandıktan sonra silinir. Arayüz ne derse desin.

use crate::adb::Adb;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub const KAYNAK: &str = "/sdcard/DCIM/Camera";

#[derive(Debug, Clone, Serialize)]
pub struct Kayit {
    pub ad: String,
    pub boyut: u64,
    /// unix saniye (son değişiklik)
    pub zaman: i64,
    /// PC'deki gün klasörü, YYYY-AA-GG (yerel saat)
    pub gun: String,
    pub video: bool,
    /// PC'de aynı boyutta kopyası var mı?
    pub aktarildi: bool,
}

#[derive(Serialize)]
pub struct Liste {
    pub kayitlar: Vec<Kayit>,
    pub klasor: String,
    /// PC'de, kayıt klasörünün bulunduğu sürücüdeki boş alan (bayt)
    pub pc_bos: Option<u64>,
}

#[derive(Clone, Serialize)]
pub struct Ilerleme {
    pub i: usize,
    pub n: usize,
    pub ad: String,
    pub dosya_bayt: u64,
    pub dosya_boyut: u64,
    pub toplam_bayt: u64,
    pub toplam_boyut: u64,
    /// bayt/saniye
    pub hiz: f64,
}

#[derive(Default, Serialize)]
pub struct Sonuc {
    pub kopyalanan: usize,
    pub zaten_vardi: usize,
    pub silinen: usize,
    pub hatalar: Vec<String>,
    pub iptal: bool,
    pub bayt: u64,
    pub sure: f64,
}

/// Kayıtların PC'deki kök klasörü. Geliştirme sırasında repo kökündeki `Kayitlar`
/// (telefon.ps1 ile aynı yer), aksi halde `Videolar\Capone`.
pub fn kok_klasor() -> PathBuf {
    if let Some(mut d) = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf))
    {
        for _ in 0..8 {
            if d.join("telefon.ps1").exists() {
                return d.join("Kayitlar");
            }
            if !d.pop() {
                break;
            }
        }
    }
    let ev = std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    ev.join("Videos").join("Capone")
}

pub fn gun(zaman: i64) -> String {
    chrono::DateTime::from_timestamp(zaman, 0)
        .map(|d| {
            d.with_timezone(&chrono::Local)
                .format("%Y-%m-%d")
                .to_string()
        })
        .unwrap_or_else(|| "tarihsiz".into())
}

fn video_mu(ad: &str) -> bool {
    let a = ad.to_ascii_lowercase();
    [".mp4", ".3gp", ".mkv", ".webm", ".mov"]
        .iter()
        .any(|u| a.ends_with(u))
}

/// Telefonda güvenle kullanılabilecek dosya adı mı? (kabuk komutuna giriyor)
fn guvenli_ad(ad: &str) -> bool {
    !ad.is_empty()
        && !ad.starts_with('.')
        && ad
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "_-. ()+".contains(c))
}

fn yerel_yol(kok: &Path, k: &Kayit) -> PathBuf {
    kok.join(&k.gun).join(&k.ad)
}

fn boyut_tutuyor(p: &Path, boyut: u64) -> bool {
    std::fs::metadata(p)
        .map(|m| m.is_file() && m.len() == boyut)
        .unwrap_or(false)
}

/// `stat -c '%n|%s|%Y'` çıktısını ayrıştırır.
fn ayristir(cikti: &str) -> Vec<(String, u64, i64)> {
    cikti
        .lines()
        .filter_map(|l| {
            let mut p = l.rsplitn(3, '|');
            let zaman = p.next()?.trim().parse().ok()?;
            let boyut = p.next()?.trim().parse().ok()?;
            let ad = p.next()?.to_string();
            Some((ad, boyut, zaman))
        })
        .collect()
}

pub fn disk_bos(p: &Path) -> Option<u64> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let mut d = p.to_path_buf();
        while !d.exists() {
            if !d.pop() {
                return None;
            }
        }
        let genis: Vec<u16> = d
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut bos = 0u64;
        let ok = unsafe {
            windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
                genis.as_ptr(),
                &mut bos,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
            )
        };
        if ok != 0 {
            Some(bos)
        } else {
            None
        }
    }
    #[cfg(not(windows))]
    {
        let _ = p;
        None
    }
}

pub async fn listele(adb: &Adb, seri: &str, kok: &Path) -> Result<Vec<Kayit>, String> {
    let komut = format!("cd {KAYNAK} 2>/dev/null && for f in *; do [ -f \"$f\" ] && stat -c '%n|%s|%Y' \"$f\"; done; true");
    let cikti = adb
        .calistir(Some(seri), &["shell", &komut], Duration::from_secs(30))
        .await?;
    let mut l: Vec<Kayit> = ayristir(&cikti)
        .into_iter()
        .map(|(ad, boyut, zaman)| {
            let mut k = Kayit {
                gun: gun(zaman),
                video: video_mu(&ad),
                ad,
                boyut,
                zaman,
                aktarildi: false,
            };
            k.aktarildi = boyut_tutuyor(&yerel_yol(kok, &k), k.boyut);
            k
        })
        .collect();
    l.sort_by_key(|k| std::cmp::Reverse(k.zaman));
    Ok(l)
}

/// Telefondaki dosyayı siler ve galeri veritabanından kaldırır.
async fn telefondan_sil(adb: &Adb, seri: &str, ad: &str) -> Result<(), String> {
    if !guvenli_ad(ad) {
        return Err(metin!(
            "{ad}: dosya adı beklenmedik karakterler içeriyor, silinmedi",
            "{ad}: the file name has unexpected characters, not deleted"
        ));
    }
    let yol = format!("{KAYNAK}/{ad}");
    adb.shell(seri, &format!("rm \"{yol}\" && content delete --uri content://media/external/file --where \"_data='{yol}'\""))
        .await
        .map(|_| ())
}

/// Aktarım durumu: aynı anda tek aktarım, iptal bayrağı.
#[derive(Default)]
pub struct Aktarim {
    calisiyor: AtomicBool,
    iptal: AtomicBool,
}

struct Bayrak<'a>(&'a AtomicBool);
impl Drop for Bayrak<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

impl Aktarim {
    pub fn iptal_et(&self) {
        self.iptal.store(true, Ordering::SeqCst);
    }

    pub fn suruyor(&self) -> bool {
        self.calisiyor.load(Ordering::SeqCst)
    }

    /// Seçilen (ya da tüm) aktarılmamış kayıtları PC'ye kopyalar. `sil` ise PC'deki kopyası
    /// doğrulanan her dosyayı telefondan siler. İlerleme "aktarim" olayıyla yayınlanır.
    pub async fn aktar(
        &self,
        app: &AppHandle,
        adb: &Adb,
        seri: &str,
        kok: &Path,
        adlar: Option<Vec<String>>,
        sil: bool,
    ) -> Result<Sonuc, String> {
        if self.calisiyor.swap(true, Ordering::SeqCst) {
            return Err(metin!(
                "Bir aktarım zaten sürüyor",
                "A transfer is already running"
            ));
        }
        let _bayrak = Bayrak(&self.calisiyor);
        self.iptal.store(false, Ordering::SeqCst);
        let basla = Instant::now();
        let mut sonuc = Sonuc::default();

        let mut liste = listele(adb, seri, kok).await?;
        if let Some(adlar) = &adlar {
            liste.retain(|k| adlar.contains(&k.ad));
        }
        liste.reverse(); // eskiden yeniye
        let kopyalanacak: Vec<&Kayit> = liste.iter().filter(|k| !k.aktarildi).collect();
        let toplam_boyut: u64 = kopyalanacak.iter().map(|k| k.boyut).sum();
        if let Some(bos) = disk_bos(kok) {
            if bos < toplam_boyut + 512 * 1024 * 1024 {
                let (gerekli, bos) = (insan(toplam_boyut + 512 * 1024 * 1024), insan(bos));
                return Err(metin!(
                    "PC'de yer yetmiyor: {gerekli} gerekli, {bos} boş",
                    "Not enough space on the PC: {gerekli} needed, {bos} free"
                ));
            }
        }

        let n = kopyalanacak.len();
        let mut toplam_bayt = 0u64;
        let mut i = 0;
        for k in &liste {
            if self.iptal.load(Ordering::SeqCst) {
                sonuc.iptal = true;
                break;
            }
            let hedef = yerel_yol(kok, k);
            if k.aktarildi {
                sonuc.zaten_vardi += 1;
            } else {
                i += 1;
                match self
                    .kopyala(
                        app,
                        adb,
                        seri,
                        k,
                        &hedef,
                        i,
                        n,
                        toplam_bayt,
                        toplam_boyut,
                        basla,
                    )
                    .await
                {
                    Ok(true) => {
                        sonuc.kopyalanan += 1;
                        toplam_bayt += k.boyut;
                    }
                    Ok(false) => {
                        sonuc.iptal = true;
                        break;
                    }
                    Err(e) => {
                        sonuc.hatalar.push(format!("{}: {e}", k.ad));
                        continue;
                    }
                }
            }
            // silme: yalnızca PC'deki kopya şu an doğrulanıyorsa
            if sil && boyut_tutuyor(&hedef, k.boyut) {
                match telefondan_sil(adb, seri, &k.ad).await {
                    Ok(()) => sonuc.silinen += 1,
                    Err(e) => {
                        let ad = &k.ad;
                        sonuc.hatalar.push(metin!(
                            "{ad}: silinemedi: {e}",
                            "{ad}: couldn't delete: {e}"
                        ))
                    }
                }
            }
        }
        sonuc.bayt = toplam_bayt;
        sonuc.sure = basla.elapsed().as_secs_f64();
        Ok(sonuc)
    }

    /// Tek dosyayı `.part` uzantısıyla çeker, boyutu doğrulanınca asıl adına taşır.
    /// Ok(false): iptal edildi.
    #[allow(clippy::too_many_arguments)]
    async fn kopyala(
        &self,
        app: &AppHandle,
        adb: &Adb,
        seri: &str,
        k: &Kayit,
        hedef: &Path,
        i: usize,
        n: usize,
        onceki: u64,
        toplam_boyut: u64,
        basla: Instant,
    ) -> Result<bool, String> {
        let klasor = hedef
            .parent()
            .ok_or_else(|| metin!("hedef klasör yok", "no target folder"))?;
        std::fs::create_dir_all(klasor)
            .map_err(|e| metin!("klasör açılamadı: {e}", "couldn't create the folder: {e}"))?;
        let parca = PathBuf::from(format!("{}.part", hedef.display()));
        let _ = std::fs::remove_file(&parca);

        let mut c = adb.komut();
        c.args(["-s", seri, "pull", "-a", &format!("{KAYNAK}/{}", k.ad)])
            .arg(&parca)
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        let mut cocuk = c
            .spawn()
            .map_err(|e| metin!("adb çalıştırılamadı: {e}", "couldn't run adb: {e}"))?;
        let mut stderr = cocuk.stderr.take();
        let ilerleme = |bayt: u64| {
            let gecen = basla.elapsed().as_secs_f64().max(0.001);
            let _ = app.emit(
                "aktarim",
                Ilerleme {
                    i,
                    n,
                    ad: k.ad.clone(),
                    dosya_bayt: bayt,
                    dosya_boyut: k.boyut,
                    toplam_bayt: onceki + bayt,
                    toplam_boyut,
                    hiz: (onceki + bayt) as f64 / gecen,
                },
            );
        };
        ilerleme(0);
        let durum = loop {
            tokio::select! {
                d = cocuk.wait() => break d.map_err(|e| e.to_string())?,
                _ = tokio::time::sleep(Duration::from_millis(250)) => {
                    if self.iptal.load(Ordering::SeqCst) {
                        let _ = cocuk.kill().await;
                        let _ = std::fs::remove_file(&parca);
                        return Ok(false);
                    }
                    ilerleme(std::fs::metadata(&parca).map(|m| m.len()).unwrap_or(0));
                }
            }
        };
        if !durum.success() {
            let mut hata = String::new();
            if let Some(s) = stderr.as_mut() {
                use tokio::io::AsyncReadExt;
                let _ = s.read_to_string(&mut hata).await;
            }
            let _ = std::fs::remove_file(&parca);
            let hata = hata.trim();
            return Err(metin!(
                "adb pull başarısız: {hata}",
                "adb pull failed: {hata}"
            ));
        }
        if !boyut_tutuyor(&parca, k.boyut) {
            let _ = std::fs::remove_file(&parca);
            return Err(metin!(
                "kopyanın boyutu tutmadı",
                "the copy's size doesn't match"
            ));
        }
        let _ = std::fs::remove_file(hedef); // varsa eksik/bozuk eski kopya
        std::fs::rename(&parca, hedef)
            .map_err(|e| metin!("yeniden adlandırılamadı: {e}", "couldn't rename: {e}"))?;
        ilerleme(k.boyut);
        Ok(true)
    }
}

/// Seçilen kayıtları telefondan siler; PC'de aynı boyutta kopyası olmayanlara dokunmaz.
pub async fn aktarilanlari_sil(
    adb: &Adb,
    seri: &str,
    kok: &Path,
    adlar: &[String],
) -> Result<Sonuc, String> {
    let basla = Instant::now();
    let liste = listele(adb, seri, kok).await?;
    let mut sonuc = Sonuc::default();
    for ad in adlar {
        let Some(k) = liste.iter().find(|k| &k.ad == ad) else {
            continue;
        };
        if !boyut_tutuyor(&yerel_yol(kok, k), k.boyut) {
            sonuc.hatalar.push(metin!(
                "{ad}: PC'de doğrulanmış kopyası yok, silinmedi",
                "{ad}: no verified copy on the PC, not deleted"
            ));
            continue;
        }
        match telefondan_sil(adb, seri, ad).await {
            Ok(()) => sonuc.silinen += 1,
            Err(e) => sonuc.hatalar.push(format!("{ad}: {e}")),
        }
    }
    sonuc.sure = basla.elapsed().as_secs_f64();
    Ok(sonuc)
}

/// Dosya Gezgini'nde klasörü (ya da bir dosyayı seçili olarak) açar.
pub fn gezginde_ac(kok: &Path, gun: Option<&str>, ad: Option<&str>) -> Result<(), String> {
    let _ = std::fs::create_dir_all(kok);
    let mut c = std::process::Command::new("explorer.exe");
    match (gun, ad) {
        (Some(g), Some(a)) if kok.join(g).join(a).exists() => {
            c.arg(format!("/select,{}", kok.join(g).join(a).display()));
        }
        (Some(g), _) if kok.join(g).exists() => {
            c.arg(kok.join(g));
        }
        _ => {
            c.arg(kok);
        }
    }
    c.spawn().map(|_| ()).map_err(|e| e.to_string())
}

pub fn insan(b: u64) -> String {
    let b = b as f64;
    if b >= 1e9 {
        format!("{:.1} GB", b / 1e9)
    } else if b >= 1e6 {
        format!("{:.0} MB", b / 1e6)
    } else {
        format!("{:.0} KB", b / 1e3)
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn stat_ayristirma() {
        let l = ayristir("20261214_101010.mp4|1234567|1765700000\nbozuk satir\n20261215_002536.jpg|42|1765750000\n");
        assert_eq!(l.len(), 2);
        assert_eq!(l[0], ("20261214_101010.mp4".into(), 1234567, 1765700000));
        assert_eq!(l[1].1, 42);
    }

    #[test]
    fn ad_guvenligi() {
        assert!(guvenli_ad("20261215_002536.jpg"));
        assert!(guvenli_ad("20261215_002536(1).mp4"));
        assert!(!guvenli_ad("a\"; rm -rf /"));
        assert!(!guvenli_ad("x'y.jpg"));
        assert!(!guvenli_ad(".pending-1-a.mp4"));
        assert!(!guvenli_ad("$(reboot).jpg"));
    }

    #[test]
    fn video_tanima() {
        assert!(video_mu("A.MP4"));
        assert!(!video_mu("a.jpg"));
    }
}
