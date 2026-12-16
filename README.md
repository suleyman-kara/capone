**Türkçe** · [English](README.en.md)

# Kamera Telefonu: Galaxy A42 5G

Bu telefon internete hiç bağlanmadan sıfırdan kuruldu ve yalnızca kamera olarak kullanılmak üzere USB (ADB) üzerinden temizlendi.
İşlem tarihi: **14 Aralık 2026**

---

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

**Yorum:** Kapasite değerleri iyi görünüyor ama kullanım sayacı yüksek. Pratik test: telefonu %100'e şarj et ve sürekli video çek. Yüzde hızlı ya da düzensiz düşüyorsa, örneğin %20–30'da aniden kapanıyorsa, batarya değişimi düşünülmeli.
Güncel değerleri görmek için: `.\telefon.ps1 Bilgi`

---

## Neler yapıldı

### 1. Kaldırılan paketler (132 adet)
Paketler `pm uninstall --user 0` ile kaldırıldı. Bu yöntem sistemden **hiçbir şeyi silmez**, sadece kullanıcıdan gizler.
Paket sayısı 390'dan 258'e düştü. Tam liste [`telefon.ps1`](telefon.ps1) dosyasının içinde.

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

**Korunanlar:** Kamera ve tüm kamera servisleri (Single Take, portre, filtreler), Galeri, fotoğraf/video düzenleyici, Dosyalarım, USB dosya aktarımı (MTP), klavye, Ayarlar, Telefon/Rehber, Cihaz Bakımı, WebView, Knox/güvenlik çekirdeği.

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
Samsung'un "Bataryayı koru" özelliği açıldı: şarj %85'te durur. Yıpranmış ve sık sık prizde duran bir batarya için daha sağlıklı. Kapatmak için: Ayarlar > Pil ve cihaz bakımı > Pil > Diğer pil ayarları > Bataryayı koru.

### 6. Capone masaüstü uygulaması
Telefon standda ve USB'de dururken her şeyi tek bir Windows uygulamasından yönetmek için **Capone** (Tauri 2 + Rust, `app/` klasörü). Plan ve aşamalar [PLAN.md](PLAN.md)'de.

```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Capone
```
Önce repo kökündeki `Capone.exe`'yi, yoksa derlenmiş sürümü açar; hiçbiri yoksa derleyip açar (Rust ve MSVC Build Tools gerekli).

**Tek dosya (Capone.exe):**
```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Paketle
```
Repo kökünde yaklaşık 16 MB'lık `Capone.exe` oluşur. adb ve scrcpy sunucusu içine gömülüdür; ilk açılışta `%LOCALAPPDATA%\Capone\araclar\` altına çıkarılır. Rust, Node ya da platform-tools gerekmez, yalnızca Windows 10/11'de hazır gelen WebView2. Başka bir bilgisayara kopyalanabilir; ilk açılışta SmartScreen "Windows bilgisayarınızı korudu" derse **Ek bilgi → Yine de çalıştır** (exe imzasız).

- Repo içinden açılırsa kayıtlar repodaki `Kayitlar\` klasörüne, başka bir yerden açılırsa `%USERPROFILE%\Videos\Capone\` (Videolar\Capone) klasörüne aktarılır.
- `Capone.exe` git'e girmez; sürümler GitHub Releases'tan dağıtılır. İçine gömülen adb ve scrcpy'nin lisansları: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

**Çalışanlar:**

| Özellik | Açıklama |
|---|---|
| Bağlantı | Telefon takılıp çıkarılınca anında algılanır; adb kapanırsa kendiliğinden toparlanır |
| Durum | Üst şeritte bağlantı, batarya, sıcaklık (40 °C sarı, 43 °C kırmızı), boş alan, model (geniş pencerede); sürüm ve ADB bilgisi logonun üzerine gelince görünür |
| Canlı görüntü | Telefon ekranı 30 fps, düşük gecikme. "Pil dostu" kalite 15 fps |
| Dokunma | Görüntüye tıklamak telefonun ekranına dokunmak demek (mod değiştirme, zoom, ayarlar) |
| Ayrı pencere | Görüntünün sağ üst köşesindeki düğme telefon ekranını kendi penceresinde açar: çerçevesiz, telefonun oranında boyutlanır, istenirse her zaman üstte. Dokunma, `Space`, `Esc` ve kayıt sayacı orada da çalışır; konum, boyut ve tercih hatırlanır. Pencere kapanınca görüntü ana pencereye döner |
| Kamera butonları | Fotoğraf modu, Video modu, **Çek / Kaydı başlat-durdur** (`Space`), Geri (`Esc`), Ana ekran, Uyandır |
| Ekranı kapat | Yayın sürerken telefonun ekranını kapatır; kayıt ve yayın sürer, pil harcaması azalır |
| Otomatik başlat | Telefon takılınca canlı görüntü kendiliğinden başlar (ayarlar hatırlanır) |
| Kayıtlar | Telefondaki fotoğraf ve videolar gün gün; hangilerinin PC'de olduğu (✓), **Yenileri PC'ye aktar** (ilerleme, hız, kalan süre, İptal), seçilenleri aktar, Dosya Gezgini'nde göster |
| Güvenli silme | **Seçilenleri telefondan sil** ya da "Aktardıktan sonra telefondan sil". Her iki yol da onay ister; bir dosya ancak PC'deki kopyasının boyutu silmeden hemen önce doğrulanırsa silinir |
| Wi-Fi | **Wi-Fi'ye geç** (USB takılıyken): telefonun Wi-Fi'sini açar, aynı ağdaysa kablosuz bağlanır, kablo çıkarılabilir. **Wi-Fi'yi kapat** Wi-Fi'yi kapatıp bağlantıyı USB'ye geri alır. Son adres hatırlanır; telefon yeniden başlarsa bir kez USB gerekir |
| Bakım: temizlik | 132 paketlik liste (`paketler.json`) gruplar halinde; her paketin durumu (kaldırıldı / devre dışı / yüklü / bu telefonda yok), paket, grup ya da hepsi için Kaldır / Geri yükle. Samsung'un kaldırmaya izin vermediği korumalı paketler (ör. oyun optimizasyon servisi) devre dışı bırakılır |
| Bakım: ayarlar | Pil ayarlarının şu anki hali ile kamera ve varsayılan değerleri yan yana; **Kamera ayarlarını uygula**, **Varsayılana dön**, **Ana ekranı sıfırla**, **Telefonu yeniden başlat** (hepsi onaylı) |
| Bakım: pil | Pil sağlığı, voltaj, kapasite; son sıfırlamadan beri pilde geçen süre, harcanan mAh ve en çok harcayanlar; **Pil testini başlat** (PilTesti/PilRaporu'nun karşılığı) |
| Konsol | Telefonda `adb shell` komutu çalıştırır, çıktı canlı akar; hazır komutlar (batarya, sıcaklıklar, depolama, son kayıtlar, CPU, çökmeler, canlı log…), ↑/↓ ile geçmiş, **Durdur** (`Ctrl+C`). Silme/kaldırma/ayar değiştiren komutlar onay ister |
| Günlük | Uygulamanın yaptığı her işlem ve hata saatiyle (Konsol sekmesinin sağında) |
| Kayıt sayacı | Telefon video kaydederken üst çubukta ve canlı görüntüde **● Kayıt 1:02:06**. Kayıt telefondan okunur, ekrana dokunarak başlatılan kayıt da görünür; Samsung'un uzun kayıtları dosyalara bölmesi tek kayıt sayılır |
| Kalan kayıt süresi | Boş alan ve son videonun boyutuna göre "≈ 22 sa video" tahmini (üst çubuk ve Bakım → Telefon) |
| Uyarılar | 40 °C'de sarı "ısınıyor", 43 °C'de kırmızı alarm bandı ve görev çubuğunda yanıp sönme; kayıt sürerken 1 saatten az yer kalınca uyarı, 10 dakikadan az kalınca alarm |
| Son 12 saat | Bakım sekmesinde batarya ve sıcaklık grafikleri (Capone açıkken dakikada bir ölçülür, üzerine gelince değer görünür) |
| Dil | Türkçe ve İngilizce. İlk açılışta Windows diline göre seçilir (Türkçe değilse İngilizce); üst şeridin sağındaki TR/EN düğmesiyle değişir, seçim hatırlanır |

Planın bütün aşamaları (0–7) bitti.

Arka planda açık kaynaklı [scrcpy](https://github.com/Genymobile/scrcpy) v5.1'in sunucu dosyası kullanılıyor (`app/src-tauri/resources/scrcpy-server`; sürüm, adres ve SHA-256 değeri `araclar.json` içinde). Telefona hiçbir uygulama yüklenmiyor; yayın sırasında geçici olarak çalışıp kapanıyor, uygulama kapanınca tünelleri de temizleniyor.

> Eski tarayıcı tabanlı canlı izleme sitesi (`canli/`, Node.js) Capone'un canlı görüntüsü çalışınca kaldırıldı. Wi-Fi ile bağlanma Capone'a taşındı (Canlı sekmesi → Bağlantı). Telefon evdeki ağa bağlanırsa internete de çıkar; Wi-Fi'yi yalnız gerektiğinde açın.

### 7. Bekleme tüketimi testi
Hangi servisin ne kadar pil yediğini ölçmek için:
1. Telefonu duvar adaptörüyle %85'e kadar şarj et.
2. `.\telefon.ps1 PilTesti` çalıştır (istatistikleri sıfırlar), kabloyu çıkar, telefonu kilitle, bir gece kendi haline bırak.
3. Ertesi gün bağla: `.\telefon.ps1 PilRaporu`. Kablosuz geçen süre, harcanan mAh ve en çok pil harcayanlar listelenir.

İlk ölçüm (14 Aralık, kamera kullanımıyla geçen 2 saat 39 dakika): toplam 1220 mAh harcandı. Bunun 492 mAh'i kamera uygulaması, 75 mAh'i kamera sunucusu, 159 mAh'i ekran. Arka plan servisleri toplamda yalnızca birkaç mAh tuttu; temizlik işe yaramış.

---

## Klasördeki dosyalar

| Dosya | Ne işe yarar |
|---|---|
| [`telefon.ps1`](telefon.ps1) | Tek script: kurulum, temizle, geri yükle, bilgi, Capone, paketle, aktar, pil testi |
| [`app/`](app/) | Capone masaüstü uygulaması (Rust + WebView2) |
| [`araclar.json`](araclar.json) | adb ve scrcpy sunucusunun sabitlenmiş sürümleri, adresleri ve SHA-256 değerleri |
| [`.github/`](.github/) | CI, sürüm derlemesi ve araç sürüm denetimi |
| [`PLAN.md`](PLAN.md) | Capone'un planı ve aşamaları |
| `Kayitlar/` | PC'ye aktarılan fotoğraf ve videolar, gün gün klasörlerde (repoda yok) |
| `platform-tools/` | Google'ın ADB aracı, resmi ve imzalı (repoda yok, `Kurulum` indirir) |
| [`kaldirma_log.txt`](kaldirma_log.txt) | Kaldırılan her paketin sonucu |
| `paketler_sistem.txt`, `paketler_3parti.txt`, `paketler_kapali.txt` | Temizlikten **önceki** paket listeleri (yedek) |

## Script kullanımı

**İlk kurulum (repo yeni klonlandıysa):** ADB ve scrcpy sunucusu repoda yok. Bu komut ikisini de `araclar.json`'daki sürümlerle indirir; ikisinin SHA-256 değerini ve ADB'nin Google imzasını doğrular. Capone'u derlemek için ayrıca Rust ve MSVC Build Tools gerekiyor (bkz. [PLAN.md](PLAN.md)).

```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Kurulum
```

Telefon USB ile bağlı ve USB hata ayıklama açık olmalı. PowerShell'i bu klasörde aç:

```powershell
# Cihaz ve batarya bilgisi
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Bilgi

# Her şeyi geri yükle (paketler + ayarlar)
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 GeriYukle

# Sadece birkaç paketi geri yükle (örnek: Play Store ve Mesajlar)
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 GeriYukle com.android.vending com.samsung.android.messaging

# Temizliği tekrar uygula (örneğin fabrika sıfırlamasından sonra)
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Temizle

# Capone uygulamasını aç
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Capone

# Yeni kayıtları PC'ye aktar (Kayitlar\YYYY-AA-GG\); -Sil ile aktarılanları telefondan siler
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Aktar
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Aktar -Sil

# Bekleme tüketimi testi
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 PilTesti
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 PilRaporu
```

## Geri dönüş
- **Fabrika ayarlarına sıfırlama:** her şey (paketler ve ayarlar) ilk günkü haline döner.
- **`telefon.ps1 GeriYukle`:** sıfırlama yapmadan, veriler silinmeden her şeyi geri getirir.

## Fotoğrafları aktarma
En kolayı: Capone'un **Kayıtlar** sekmesi ya da `.\telefon.ps1 Aktar`. Dosyalar `Kayitlar\YYYY-AA-GG\` klasörüne kopyalanır, daha önce aktarılanlar atlanır. Silme seçeneği yalnızca bilgisayardaki kopyanın boyutu doğrulandıktan sonra siler.
Elle yapmak istersen: telefonu kabloyla bağla, bildirimden **"Dosya aktarımı"**nı seç. Dosyalar `Bu Bilgisayar > Galaxy A42 5G > Phone > DCIM > Camera` klasöründe.

## Dikkat edilecekler
- Google Play Hizmetleri kaldırıldığı için Google tabanlı hiçbir özellik çalışmaz. İnternete bağlanmayacak bir telefonda bunun bir etkisi yok.
- Kameradaki "Eğlence" (Snapchat lensleri) ve AR modları yok.
- Yazılım güncellemesi kapalı. Telefon internete bağlansa bile güncelleme almaz.
- USB hata ayıklama açık kaldı. Bir daha bilgisayara bağlamayacaksan Ayarlar > Geliştirici seçenekleri'nden kapatabilirsin.

## Sürümler ve CI

[![CI](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml/badge.svg)](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml)

- **Hazır exe:** [Releases](https://github.com/suleyman-kara/capone/releases) sayfasında `Capone.exe` (tek dosya, adb ve scrcpy sunucusu içinde), `SHA256SUMS.txt` ve platform-tools lisans dosyası var. İndirdikten sonra doğrulamak için: `Get-FileHash .\Capone.exe -Algorithm SHA256` ve çıkan değeri `SHA256SUMS.txt` ile karşılaştır. Exe imzasız olduğu için SmartScreen ilk açılışta uyarabilir.
- **Araç sürümleri** tek yerde: [`araclar.json`](araclar.json) (adb ve scrcpy sunucusunun adresi ve SHA-256 değeri). `telefon.ps1 Kurulum` ve sürüm derlemesi bu dosyayı kullanır.
- **CI** ([`ci.yml`](.github/workflows/ci.yml)): her push ve PR'da `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`. Ayrıca Google'ın en yeni kararlı platform-tools sürümünü ve scrcpy'nin son sürümünü kontrol eder; `araclar.json` geride kalırsa uyarı verir. Haftada bir (pazartesi) kendiliğinden de çalışır.
- **Yeni sürüm çıkarmak:** `app/src-tauri/Cargo.toml` ve `app/src-tauri/tauri.conf.json` içindeki sürümü birlikte artır (bir test ikisinin aynı olduğunu denetler), commit et, sonra `git tag vX.Y.Z` ve `git push origin vX.Y.Z`. [`release.yml`](.github/workflows/release.yml) araçları indirip doğrular, exe'yi derler ve Release'i oluşturur. Etiket Cargo.toml sürümüyle aynı değilse durur. Actions sekmesinden elle çalıştırılırsa Release açmadan yalnızca deneme derlemesi yapar.

## Lisans

Capone ve bu repodaki script'ler [MIT lisansı](LICENSE) ile dağıtılır. `Capone.exe`'nin içine gömülen adb ve scrcpy sunucusunun lisansları için: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
