# Plan: Kamera Telefonu masaüstü uygulaması (Tauri 2 + Rust)

> İlk geliştirme planı, 0–7 tamamlandı. Güncel çalışma kuralları [AGENTS.md](AGENTS.md), sürüm ve WinGet takibi [DEVIR.md](DEVIR.md) içinde.
> Original roadmap, stages 0–7 complete. See [AGENTS.md](AGENTS.md) for working conventions and [DEVIR.en.md](DEVIR.en.md) for release and WinGet status.

## Amaç
Telefon bir **standda**, USB ile bilgisayara bağlı ve şarjda dururken her şeyin tek bir Windows uygulamasından yapılması:
canlı görüntü, kamera kontrolü, kayıt aktarma, bakım işleri ve bir konsol. Tarayıcı, Node sunucusu ya da PowerShell penceresi gerekmeyecek.

## Kararlar
| Konu | Karar |
|---|---|
| Yapı | **Tauri 2**: Rust arka uç ve Windows'un WebView2 penceresi (kurulu, sürüm 158) |
| Derleme | **rustup + MSVC Build Tools** |
| Arayüz | `app/ui/` içinde HTML, CSS, JavaScript ve WebCodecs |
| Bağlantı | Varsayılan USB (stand + şarj), Wi-Fi isteğe bağlı |
| Konsol | Uygulama içinde sekme, script işleri butonla |
| Paket listesi | Tek kaynak: `paketler.json`, hem `telefon.ps1` hem uygulama okur |

## Mimari
```
app/
  src-tauri/            Rust
    src/adb.rs          adb.exe'yi çalıştırma, cihaz bulma, takılıp çıkarılmayı izleme
    src/scrcpy.rs       sunucuyu gönderme, forward tcp:0, video/kontrol soketleri, mesajlar
    src/main.rs         Tauri komutları, kamera ve ayrı pencere
    src/kayitlar.rs     liste, aktarım, dosya boyutu doğrulaması ve silme
    src/device.rs       batarya, sıcaklık, alan ve kayıt durumu
    src/wifi.rs         Wi-Fi ADB
    src/bakim.rs        paket işlemleri, pil ayarları ve raporu
    src/konsol.rs       adb shell ve canlı çıktı
    src/dil.rs          iki dilde Rust mesajları
    src/gomulu.rs       gömülü araçları çıkarma
    resources/          scrcpy-server (ADB depo kökündeki platform-tools/ içinde)
  ui/                   HTML/JS (fetch yerine Tauri invoke + Channel)
```
Node sunucusunun yaptığı her şey Rust'a taşınır. Uygulama kapanınca telefondaki scrcpy sunucusu ve adb tünelleri temizlenir.

## Sekmeler
1. **Canlı:** görüntü, dokunma, Fotoğraf/Video modu, Çek/Kayıt (`Space`), ekranı kapat, kalite seçimi
2. **Kayıtlar:** telefondaki dosyalar, aktarım ilerlemesi, doğrulanmış silme, klasörü aç
3. **Bakım:** Temizle, Geri yükle (tümü veya seçili paket), Bilgi, Pil testi ve Pil raporu, Bataryayı koru açma/kapama
4. **Konsol:** `adb shell` komut satırı (geçmiş, hazır komutlar), uygulama günlüğü. Telefonu değiştiren komutlarda (`rm`, `pm uninstall`, `settings put` …) onay sorulur.

## Stand için ekler
- Telefon takılınca otomatik bağlanma ve (isteğe bağlı) canlı görüntüyü otomatik başlatma
- **Kayıt göstergesi ve süre sayacı**, kalan alana göre "yaklaşık X saat kayıt" tahmini
- **Isı uyarısı:** şarj ve uzun kayıt telefonu ısıtır; 40 °C'de uyarı, 43 °C'de belirgin alarm
- Şarj durumu (%85 koruma açık/kapalı), pil grafiği
- Pencere ayarlarının hatırlanması (kalite, ekranı kapat, son sekme)

## Aşamalar
| # | İş | Bitti sayılması için |
|---|---|---|
| 0 | rustup + MSVC Build Tools kurulumu | `cargo --version` çalışır, boş Tauri penceresi açılır |
| 1 | Uygulama iskeleti, adb sarmalayıcı, durum paneli | Telefon takılı/çıkık ve batarya bilgisi canlı görünür |
| 2 | Canlı görüntü ve kontrol (Node sunucusundan port) | Görüntü, dokunma ve kayıt butonu uygulamada çalışır |
| 3 | Kayıtlar sekmesi | Aktarım ve doğrulanmış silme çalışır |
| 4 | Bakım sekmesi ve `paketler.json` | Butonlar script ile aynı sonucu verir; `telefon.ps1` aynı listeyi okur |
| 5 | Konsol sekmesi | Komut çalışır, çıktı akar, riskli komutta onay sorulur |
| 6 | Stand ekleri | Sayaç, ısı uyarısı ve otomatik bağlanma çalışır |
| 7 | Paketleme | Tek `.exe` (ve isteğe bağlı kurulum dosyası), README güncel, commit |

Fiziksel cihaz testlerinin kapsamı için devir notlarını ve kullanıcı onayını kontrol et.

**Durum:** ✅ Aşama 0 · ✅ Aşama 1 · ✅ Aşama 2 · ✅ Aşama 3 · ✅ Aşama 4 · ✅ Aşama 5 · ✅ Aşama 6 · ✅ Aşama 7

Geliştirme sırasında çalıştırmak için (repo kökünde `platform-tools/` olmalı, yoksa `.\telefon.ps1 Kurulum`):
```powershell
cd app\src-tauri
cargo run          # geliştirme penceresi
cargo test         # birim testleri
```

## Verilen kararlar
- Node sitesi (`canli/`) aşama 2 bitince **silindi**. Wi-Fi ADB özelliği Capone'a eklendi (`wifi.rs`, Canlı sekmesi → Bağlantı).
- İmzasız `.exe` için SmartScreen uyarısı kabul: imzalama yapılmayacak.
- Paketleme: kurulum dosyası yerine tek taşınabilir `Capone.exe` (`.\telefon.ps1 Paketle`). adb ve scrcpy sürüm derlemesine gömülü (`build.rs`, `gomulu.rs`), ilk açılışta `%LOCALAPPDATA%\Capone\araclar\` altına çıkarılır.

## Açık konular
- Uygulama Windows ile birlikte açılsın mı? (Şimdilik hayır; istenirse aşama 6'da ayara eklenir.)
