**Türkçe** · [English](BAKIM.en.md) · [Capone](README.md)

# Galaxy A42 5G bakım notları

Bu kayıt, 14 Aralık 2026'da internete bağlanmadan kurulan ve yalnızca kamera olarak kullanılan **SM-A426B** içindir. Capone ile çekim yapmak için bu işlemlerin hiçbirine gerek yok.

> **Dikkat** — Liste Google Play Hizmetleri, Play Store ve yazılım güncelleme bileşenlerini içerir. Uygulamaların verilerini kaybedebilirsin. Capone'un Bakım sekmesindeki model kontrolü `telefon.ps1` için geçerli değil. Betiği kullanmadan önce `.\telefon.ps1 Bilgi` ile cihazı kontrol et ve verilerini yedekle.

## Telefon bilgileri

| | |
|---|---|
| Model | Samsung Galaxy A42 5G (**SM-A426B**) |
| Android | 12 (API 31), One UI 4.1 |
| Yazılım sürümü | SP1A.210812.016.A426BXXS7DXF1 |
| Bölge kodu (CSC) | THL (Tayland) |
| Ekran | 720 × 1600 |
| SIM | Yok |

## Batarya durumu

| Ölçüm | Değer | Açıklama |
|---|---|---|
| Sistem sağlık durumu | **İyi** (health = 2) | Android'in genel değerlendirmesi |
| Fabrika kapasitesi | 5000 mAh | |
| Tahmini kapasite | 4860 mAh | Sıfırlamadan sonraki ilk hesap, henüz oturmamış olabilir |
| Kullanım sayacı | 108492 | Muhtemelen **yaklaşık 1085 tam şarj döngüsü**, yani yoğun kullanılmış |
| Kayıtlı en yüksek sıcaklık | 53,6 °C | |
| Batarya tarihi kaydı | 28 Ocak 2021 | |
| `*#0228#` ekranı | Yalnızca voltaj gösteriyor | ASOC/BSOH bu modelde görünmüyor |

**İlk değerlendirme** — Kapasite değerleri iyi görünüyor ama kullanım sayacı yüksek. Pratik bir test için telefonu %100'e şarj et ve sürekli video çek. Yüzde hızlı ya da düzensiz düşüyorsa, örneğin %20–30'da aniden kapanıyorsa, batarya değişimi düşünülmeli.
Güncel değerler için `.\telefon.ps1 Bilgi` çalıştır.

---

## Neler yapıldı

### 1. Kaldırılan paketler (132 adet)
Paketler `pm uninstall --user 0` ile kaldırıldı. İşlem Android kullanıcısı 0 için geçerlidir. Sistem bölümündeki paketler yerinde kalır.
Paket sayısı 390'dan 258'e düştü. Güncel liste [paketler.json](paketler.json) dosyasındadır.

| Grup | Neler |
|---|---|
| Üçüncü taraf | Facebook (+ arka plan servisleri), OneDrive, Link to Windows, Netflix, Hiya, Aura, sözlük |
| Google uygulamaları | Chrome, Haritalar, YouTube, Gmail, Meet/Duo, Google uygulaması/Asistan, Android Auto, ARCore, Canlı Altyazı, yazdırma servisleri |
| Google altyapısı | **Google Play Hizmetleri, Play Store**, Services Framework, senkronizasyon, TTS, kurulum sihirbazı |
| Bixby ve öneriler | Bixby, Samsung Free, Bixby Vision, akıllı öneriler, Finder araması |
| Oyun / AR | Game Launcher, Game Booster, GOS, AR Emoji, AR Zone, çıkartmalar, AR Doodle, Snapchat lensleri |
| Samsung hesap ve servisleri | Samsung hesabı, Cloud, Galaxy Store, Tema Mağazası, Pay, Pass, Health, Cihazımı Bul |
| Telemetri / güncelleme | Tanılama ve kullanım raporlama, yazılım güncelleme (FOTA), push servisleri, reklam ve konum takibi |
| Bağlantı / paylaşım | Smart View, Quick Share, Smart Switch, devamlılık servisleri, SmartThings |
| Arayüz | Kenar paneller, Güvenli Klasör, Dual Messenger, dinamik kilit ekranı, FM radyo, büyüteç, tek elle kullanım |
| İletişim | Samsung Mesajlar, RCS sohbet, Takvim, Hatırlatıcı, akıllı arama |

Kamera ve tüm kamera servisleri (Single Take, portre, filtreler), Galeri, fotoğraf/video düzenleyici, Dosyalarım, USB dosya aktarımı (MTP), klavye, Ayarlar, Telefon/Rehber, Cihaz Bakımı, WebView ve Knox güvenlik bileşenleri korundu.

### 2. Pil ayarları
| Ayar | Önce | Sonra |
|---|---|---|
| Uçak modu | Kapalı | **Açık** (SIM yok, modem boşuna şebeke arıyordu) |
| Wi-Fi / Bluetooth | Açık | **Kapalı** |
| Mobil veri | Açık | **Kapalı** |
| Konum (GPS) | Kapalı | **Kapalı** |
| Kameranın konum izni | Var | **Kaldırıldı** (fotoğraflara konum yazılmaz) |
| Karanlık mod | Kapalı | **Açık** (OLED ekranda pil tasarrufu) |
| Animasyon hızları | 1x | **0.5x** |
| Dokunma titreşimi | Açık | **Kapalı** |
| Uyarlanabilir pil | – | **Açık** |
| Ekran zaman aşımı | 30 sn | 30 sn (değişmedi) |
| Otomatik parlaklık | Açık | Açık (değişmedi) |

### 3. Tarih ve saat
Telefon internete bağlı olmadığı için tarihi **23 Haziran 2024**'te kalmıştı. Bu tarih fotoğraflara da yanlış yazılırdı. Saat bilgisayara göre **14 Aralık 2026** olarak ayarlandı (İstanbul, GMT+3). Otomatik saat kapatıldı. Telefon zamanla birkaç dakika kayabilir, ara sıra kontrol etmekte fayda var.

### 4. Bildirim ve boş simgeler
- "App updates are ready / Connect to a network" bildirimi, Google kurulum sihirbazı kaldırılarak susturuldu.
- Uygulama ekranındaki boş **TikTok** ve **Lazada** simgeleri, internet gelince kendiliğinden yüklenecek reklam yer tutucularıydı. Otomatik yükleme listesi (`android.autoinstalls.config.samsung`) kaldırıldı ve launcher düzeni sıfırlandı. Uygulama ekranında artık Dosyalarım, Telefon, Kamera, Galeri, Saat, Rehber ve Ayarlar var.

### 5. Bataryayı koru (%85)
Samsung'un "Bataryayı koru" özelliği açıldı. Şarj %85'te durur. Yıpranmış ve sık sık prizde duran bir batarya için daha sağlıklı. Ayarın yolu Ayarlar > Pil ve cihaz bakımı > Pil > Diğer pil ayarları > Bataryayı koru.

### 6. Bekleme tüketimi testi
Bekleme sırasında pil tüketimini ölçmek için şu adımları izleyebilirsin.

1. Telefonu duvar adaptörüyle %85'e kadar şarj et.
2. `.\telefon.ps1 PilTesti` çalıştır (istatistikleri sıfırlar), kabloyu çıkar, telefonu kilitle, bir gece kendi haline bırak.
3. Ertesi gün bağla ve `.\telefon.ps1 PilRaporu` çalıştır. Kablosuz geçen süre, harcanan mAh ve en çok pil harcayanlar listelenir.

14 Aralık'taki ilk ölçüm kamera kullanımını da içeriyordu. 2 saat 39 dakikada toplam 1220 mAh harcandı. Kamera uygulaması 492 mAh, kamera sunucusu 75 mAh, ekran 159 mAh tüketti. Arka plan servisleri toplamda yalnızca birkaç mAh harcadı.

---

## Klasördeki dosyalar

| Dosya | Ne işe yarar |
|---|---|
| [`telefon.ps1`](telefon.ps1) | PowerShell betiği ile kurulum, temizle, geri yükle, bilgi, Capone, paketle, aktar, pil testi |
| [`app/`](app/) | Capone masaüstü uygulaması (Rust + WebView2) |
| [`araclar.json`](araclar.json) | adb ve scrcpy sunucusunun sabitlenmiş sürümleri, adresleri ve SHA-256 değerleri |
| [`.github/`](.github/) | CI, sürüm derlemesi ve araç sürüm denetimi |
| [`PLAN.md`](PLAN.md) | Capone'un planı ve aşamaları |
| `Kayitlar/` | PC'ye aktarılan fotoğraf ve videolar, gün gün klasörlerde (repoda yok) |
| `platform-tools/` | Google'ın ADB aracı, resmi ve imzalı (repoda yok, `Kurulum` indirir) |
| [`kaldirma_log.txt`](kaldirma_log.txt) | Kaldırılan her paketin sonucu |
| `paketler_sistem.txt`, `paketler_3parti.txt`, `paketler_kapali.txt` | Temizlikten **önceki** paket listeleri (yedek) |

## PowerShell komutları

[Kaynak koddan derleme](README.md#kaynaktan-derleme) bölümündeki `Kurulum` komutu araçları hazırlar. PowerShell'i depo kökünde aç. Telefon işlemleri için USB hata ayıklamayı aç ve bilgisayara izin ver.

| Komut | Etkisi |
|---|---|
| `.\telefon.ps1 Bilgi` | Model, yazılım, pil ve paket sayısını gösterir. |
| `.\telefon.ps1 Capone` | Önce kökteki exe'yi arar. Derlenmiş bir kopya yoksa uygulamayı derleyip açar. |
| `.\telefon.ps1 Aktar` | Yeni kayıtları PC'ye kopyalar. |
| `.\telefon.ps1 Aktar -Sil` | **Telefondan siler.** PC'de aynı boyutta kopyası bulunan eski aktarımları da kapsar. |
| `.\telefon.ps1 PilTesti` | Pil istatistiklerini sıfırlar. |
| `.\telefon.ps1 PilRaporu` | Son sıfırlamadan bu yana tüketimi gösterir. |
| `.\telefon.ps1 Temizle` | Listedeki paketleri kaldırır veya devre dışı bırakır, pil ayarlarını uygular ve ana ekran düzenini sıfırlar. |
| `.\telefon.ps1 GeriYukle` | Listedeki paketleri yeniden etkinleştirmeyi dener ve betikteki varsayılan ayarları uygular. |
| `.\telefon.ps1 GeriYukle com.android.vending com.samsung.android.messaging` | Yalnızca Play Store ve Samsung Mesajlar'ı geri yüklemeyi dener. |

## Geri dönüş

`GeriYukle` telefonda hâlâ bulunan paketleri kullanıcıya yeniden açabilir. Silinen uygulama verilerini, eski ana ekran düzenini veya kişisel ayarları geri getirmez. Fabrika ayarlarına sıfırlama cihazdaki kullanıcı verilerini siler.

## Fotoğrafları aktarma
Capone'un **Kayıtlar** sekmesini ya da `.\telefon.ps1 Aktar` komutunu kullanabilirsin. Betik dosyaları `Kayitlar\YYYY-AA-GG\` klasörüne kopyalar ve aynı boyutta kopyası olanları atlar.
Elle yapmak istersen telefonu kabloyla bağla, bildirimden **"Dosya aktarımı"**nı seç. Dosyalar `Bu Bilgisayar > Galaxy A42 5G > Phone > DCIM > Camera` klasöründe.

## Dikkat edilecekler
- Google Play Hizmetleri kaldırıldığı için bu hizmetlere bağlı özellikler çalışmayabilir.
- Kameradaki "Eğlence" (Snapchat lensleri) ve AR modları yok.
- Yazılım güncellemesi kapalı. Telefon internete bağlansa bile güncelleme almaz.
- USB hata ayıklama açık kaldı. Bir daha bilgisayara bağlamayacaksan Ayarlar > Geliştirici seçenekleri'nden kapatabilirsin.
