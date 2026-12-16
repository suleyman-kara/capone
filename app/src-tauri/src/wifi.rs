//! Kablosuz ADB. Telefon USB'deyken Wi-Fi'yi açar, adbd'yi 5555 portunda dinlemeye
//! geçirir ve bilgisayarı Wi-Fi üzerinden bağlar; sonra kablo çıkarılabilir.
//! Kapatırken adbd'yi yeniden yalnız USB'ye alır ve telefonun Wi-Fi'sini kapatır.
//! Telefon yeniden başlatılırsa Wi-Fi bağlantısı için bir kez daha USB gerekir.

use crate::adb::{Adb, Cihaz};
use serde::Serialize;
use std::net::SocketAddrV4;
use std::time::Duration;

pub const PORT: u16 = 5555;

#[derive(Serialize)]
pub struct Sonuc {
    /// "baglandi" | "ag_yok"
    pub durum: &'static str,
    pub adres: Option<String>,
    pub mesaj: String,
}

/// `ip -f inet addr show wlan0` çıktısından IPv4 adresini çıkarır.
fn ip_ayristir(cikti: &str) -> Option<String> {
    cikti.lines().find_map(|l| {
        let l = l.trim();
        let adres = l.strip_prefix("inet ")?.split('/').next()?;
        adres
            .parse::<std::net::Ipv4Addr>()
            .ok()
            .map(|a| a.to_string())
    })
}

pub async fn ip_al(adb: &Adb, seri: &str) -> Option<String> {
    adb.shell(seri, "ip -f inet addr show wlan0")
        .await
        .ok()
        .and_then(|c| ip_ayristir(&c))
}

/// "192.168.1.5:5555" biçiminde mi? (yalnızca IPv4:port kabul edilir)
pub fn adres_gecerli(adres: &str) -> bool {
    adres.parse::<SocketAddrV4>().is_ok()
}

/// adb connect; adb başarısızlıkta da 0 döndürdüğü için çıktıya bakılır.
pub async fn baglan(adb: &Adb, adres: &str) -> Result<(), String> {
    if !adres_gecerli(adres) {
        return Err(metin!(
            "Geçersiz adres: {adres}",
            "Invalid address: {adres}"
        ));
    }
    let cikti = adb
        .calistir(None, &["connect", adres], Duration::from_secs(15))
        .await?;
    let c = cikti.trim();
    if c.contains("connected to") && !c.contains("failed") && !c.contains("cannot") {
        Ok(())
    } else {
        Err(metin!(
            "{adres} adresine bağlanılamadı ({c}). Telefon yeniden başlatıldıysa USB ile bağlayıp tekrar \"Wi-Fi'ye geç\"e bas.",
            "Couldn't connect to {adres} ({c}). If the phone restarted, connect it with USB and press \"Switch to Wi-Fi\" again."
        ))
    }
}

/// USB'deki telefonu Wi-Fi bağlantısına hazırlar ve bağlanır.
pub async fn hazirla(adb: &Adb, seri: &str) -> Result<Sonuc, String> {
    adb.shell(seri, "svc wifi enable").await?;
    let mut ip = None;
    for _ in 0..24 {
        ip = ip_al(adb, seri).await;
        if ip.is_some() {
            break;
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    let Some(ip) = ip else {
        return Ok(Sonuc {
            durum: "ag_yok",
            adres: None,
            mesaj: metin!(
                "Telefonun Wi-Fi'si açıldı ama bir ağa bağlı değil. Telefonda bilgisayarın bağlı olduğu ağı seç (\"Wi-Fi ayarları\" düğmesi ya da canlı görüntü), sonra tekrar \"Wi-Fi'ye geç\"e bas.",
                "The phone's Wi-Fi is on, but it isn't connected to a network. On the phone, pick the network your PC is on (with the \"Wi-Fi settings\" button or the live view), then press \"Switch to Wi-Fi\" again."
            ),
        });
    };
    adb.calistir(
        Some(seri),
        &["tcpip", &PORT.to_string()],
        Duration::from_secs(15),
    )
    .await?;
    // adbd yeniden başlıyor: USB bağlantısı bir an düşüp geri gelir
    let adres = format!("{ip}:{PORT}");
    let mut son_hata = String::new();
    for _ in 0..6 {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        match baglan(adb, &adres).await {
            Ok(()) => {
                return Ok(Sonuc {
                    durum: "baglandi",
                    mesaj: metin!(
                        "Wi-Fi hazır ({adres}). Artık kabloyu çıkarabilirsin.",
                        "Wi-Fi is ready ({adres}). You can unplug the cable now."
                    ),
                    adres: Some(adres),
                })
            }
            Err(e) => son_hata = e,
        }
    }
    Err(metin!(
        "Telefonun Wi-Fi adresi {ip} ama bilgisayar ulaşamadı. İkisi aynı ağda mı? ({son_hata})",
        "The phone's Wi-Fi address is {ip}, but the PC can't reach it. Are they on the same network? ({son_hata})"
    ))
}

/// Wi-Fi bağlantılarını keser, adbd'yi yalnız USB'ye alır ve telefonun Wi-Fi'sini kapatır.
pub async fn kapat(adb: &Adb, cihazlar: &[Cihaz]) -> Result<String, String> {
    let usb = cihazlar.iter().find(|c| c.hazir() && !c.wifi);
    let kablosuz: Vec<&Cihaz> = cihazlar.iter().filter(|c| c.wifi).collect();
    let mut notlar = Vec::new();
    match usb {
        Some(u) => {
            adb.shell(&u.seri, "svc wifi disable").await?;
            for c in &kablosuz {
                let _ = adb
                    .calistir(None, &["disconnect", &c.seri], Duration::from_secs(10))
                    .await;
            }
            // adbd'yi 5555'te dinlemekten çıkar (aynı ağdaki başka cihazlara kapı açık kalmasın)
            let _ = adb
                .calistir(Some(&u.seri), &["usb"], Duration::from_secs(15))
                .await;
            notlar.push(metin!(
                "Wi-Fi kapatıldı, bağlantı USB'ye döndü.",
                "Wi-Fi turned off; the connection is back on USB."
            ));
        }
        None => {
            let Some(k) = kablosuz.iter().find(|c| c.hazir()) else {
                return Err(metin!("Telefon bağlı değil", "Phone not connected"));
            };
            // bağlantı bu komutla kopacağı için yanıt beklemeden gönder
            let _ = adb
                .calistir(
                    Some(&k.seri),
                    &["shell", "svc wifi disable"],
                    Duration::from_secs(4),
                )
                .await;
            for c in &kablosuz {
                let _ = adb
                    .calistir(None, &["disconnect", &c.seri], Duration::from_secs(10))
                    .await;
            }
            notlar.push(metin!(
                "Telefonun Wi-Fi'si kapatıldı ve bağlantı kesildi. Tekrar bağlanmak için USB kablosunu tak.",
                "The phone's Wi-Fi is off and the connection was closed. Plug in the USB cable to reconnect."
            ));
        }
    }
    Ok(notlar.join(" "))
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn ip_cikarma() {
        let c = "30: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    inet 192.168.1.42/24 brd 192.168.1.255 scope global wlan0\n";
        assert_eq!(ip_ayristir(c).as_deref(), Some("192.168.1.42"));
        assert_eq!(ip_ayristir("Device \"wlan0\" does not exist."), None);
        assert_eq!(ip_ayristir(""), None);
    }

    #[test]
    fn adres_denetimi() {
        assert!(adres_gecerli("192.168.1.42:5555"));
        assert!(!adres_gecerli("192.168.1.42"));
        assert!(!adres_gecerli("evil; rm -rf /:5555"));
        assert!(!adres_gecerli("example.com:5555"));
    }
}
