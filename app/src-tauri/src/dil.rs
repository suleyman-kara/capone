//! Kullanıcıya giden mesajların (hata, bildirim) dili. Arayüz seçili dili `dil_ayarla`
//! komutuyla bildirir; varsayılan Türkçe.
//!
//! Ekranda kalıcı duran veriler (pil durumu, süreler, sistem uygulaması adları) burada
//! çevrilmez: kod ya da sayı olarak gider, arayüz kendi sözlüğüyle yazar. Böylece dil
//! değişince telefondan yeniden okumadan güncellenir.

use std::sync::atomic::{AtomicBool, Ordering};

static INGILIZCE: AtomicBool = AtomicBool::new(false);

pub fn ayarla(dil: &str) {
    INGILIZCE.store(dil == "en", Ordering::Relaxed);
}

pub fn ingilizce() -> bool {
    INGILIZCE.load(Ordering::Relaxed)
}

/// `metin!("Türkçe {x}", "English {x}")` → seçili dildeki biçimlenmiş `String`.
macro_rules! metin {
    ($tr:literal, $en:literal) => {
        if $crate::dil::ingilizce() {
            format!($en)
        } else {
            format!($tr)
        }
    };
}

#[cfg(test)]
mod testler {
    #[test]
    fn iki_dil() {
        let n = 3;
        assert_eq!(metin!("{n} dosya", "{n} files"), "3 dosya");
        super::ayarla("en");
        assert_eq!(metin!("{n} dosya", "{n} files"), "3 files");
        super::ayarla("tr");
        assert_eq!(metin!("{n} dosya", "{n} files"), "3 dosya");
    }
}
