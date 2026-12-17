**Türkçe** · [English](README.en.md)

# Capone

Standdaki Android telefonunu Windows'tan yönet. USB veya Wi-Fi üzerinden kadrajı canlı izle, boşluk tuşuyla çekimi başlat ve yeni kayıtları bilgisayarına aktar.

**[Capone.exe'yi indir](https://github.com/suleyman-kara/capone/releases/latest)** · [Galaxy A42 bakım notları](BAKIM.md) · [MIT lisansı](LICENSE)

[![CI](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml/badge.svg)](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml)

## İlk çekim

Windows 10 veya 11, WebView2 ve veri aktarabilen bir USB kablosu gerekir. Tek dosyalık uygulama ADB ve [scrcpy](https://github.com/Genymobile/scrcpy) sunucusunu içerir. Telefona uygulama kurman veya paket kaldırman gerekmez.

1. [Son sürümden](https://github.com/suleyman-kara/capone/releases/latest) `Capone.exe` ve `SHA256SUMS.txt` dosyalarını indir. Exe imzasız olduğu için SmartScreen uyarı gösterebilir. İndirme klasöründe PowerShell'i aç ve sonucu `SHA256SUMS.txt` içindeki `Capone.exe` satırıyla karşılaştır. Değerler farklıysa dosyayı çalıştırma.

   ```powershell
   Get-FileHash .\Capone.exe -Algorithm SHA256
   ```

2. Telefonda **Geliştirici seçenekleri → USB hata ayıklama** ayarını aç. Kabloyu bağla, ekran kilidini aç ve kendi bilgisayarına izin ver.
3. `Capone.exe` dosyasını çalıştır. **Canlı** sekmesinde **Video modu**'nu seç. Telefonda video modunun açıldığını kontrol et. `Space` ile kaydı başlat, aynı tuşla durdur. `Esc` geri döner.
4. **Kayıtlar → Yenileri PC'ye aktar** ile çekimlerini kopyala. Capone, `DCIM/Camera` içindeki dosyaları `%USERPROFILE%\Videos\Capone` altında günlere ayırır. Depo içinden çalıştırıldığında hedef `Kayitlar\` klasörüdür.

**Kablosuz çekim için** bilgisayar ve telefonu aynı yerel ağa bağla. USB takılıyken **Canlı → Wi-Fi'ye geç** seçeneğini kullan. Bağlantı kurulunca kabloyu çıkarabilirsin. Telefon yeniden başlatılırsa ilk bağlantı için tekrar USB gerekir.

## Çekim sırasında

| Sekme | Neler yapabilirsin? |
|---|---|
| **Canlı** | Görüntüye tıklayarak telefona dokun. Önizlemeyi her zaman üstte tutabileceğin ayrı bir pencereye taşı. 30 fps veya pil dostu 15 fps seç. Yayın sürerken telefon ekranını kapat. |
| **Kayıtlar** | PC'deki kopyaları gör, seçili dosyaları aktar veya aktarımı iptal et. Capone telefondan silmeden önce onay ister ve PC'deki kopyanın boyutunu yeniden kontrol eder. |
| **Bakım** | Pil sağlığını, tahmini kayıt süresini ve son 12 saatin pil ve sıcaklık grafiklerini incele. Mevcut pil ayarlarını kamera ve varsayılan değerlerle karşılaştır. |
| **Konsol** | Hazır komutları veya kendi `adb shell` komutlarını çalıştır. Canlı çıktıyı, komut geçmişini ve uygulama günlüğünü izle. |

Kayıt sayacı telefonda başlatılan çekimleri de izler. Pil sıcaklığı 40 °C'ye ulaştığında sarı, 43 °C'de kırmızı uyarı görünür. Kayıt sırasında tahmini boş süre bir saatin altına indiğinde uyarı, on dakikanın altına indiğinde alarm verilir.

Üst çubuktaki **TR/EN** düğmesiyle dili değiştirebilirsin. Capone seçimini hatırlar.

## Telefon uyumluluğu

**v0.1.0 kullananlar için** — Bu sürümde model kontrolü yoktur ve video düğmesi sabit bir noktaya dokunur. SM-A426B dışındaki cihazlarda paket temizliğini kullanma.

Capone, Android 12 yüklü **Samsung Galaxy A42 5G (SM-A426B)** için geliştirildi. Video düğmesi dikey ekranda çözünürlüğe göre hesaplanan bir noktaya dokunur. Kamera düzeni farklıysa canlı görüntüde video sekmesine kendin tıkla.

> **Paket temizliği isteğe bağlıdır.** Bakım sekmesinde paket kaldırma ve geri yükleme yalnızca SM-A426B için açıktır. Liste Google Play Store ve Google Play Hizmetleri'ni içerir. [Cihaza özel işlemler ve PowerShell komutları](BAKIM.md) ayrı belgede açıklanmıştır.

## Kaynaktan derleme

[Geliştirme ve devir notları](DEVIR.md) sürüm geçmişini, WinGet başvurusunu ve demo üretimini kapsar.

Rust (MSVC) ve Visual Studio C++ Build Tools kurulu bir Windows bilgisayarda depo kökünden çalıştır.

```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Kurulum
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Paketle
```

`Kurulum`, [araclar.json](araclar.json) içindeki sabit sürümleri indirir, SHA-256 değerlerini ve ADB'nin Google imzasını doğrular. `Paketle` depo kökünde `Capone.exe` oluşturur. İlk açılışta araçlar `%LOCALAPPDATA%\Capone\araclar` altına çıkarılır.

[Tauri 2 ve Rust](app/src-tauri/) ile [HTML, CSS ve JavaScript arayüzü](app/ui/) birlikte derlenir. Arayüz değişikliklerinden sonra `app/src-tauri` içinde `cargo build` çalıştır. [Geliştirme planı](PLAN.md) uygulamanın aşamalarını anlatır.

[CI](.github/workflows/ci.yml) biçimlendirmeyi, Clippy uyarılarını, testleri ve araç sürümlerini denetler. Yeni sürüm için `Cargo.toml` ve `tauri.conf.json` sürümlerini eşitle. Eşleşen `vX.Y.Z` etiketi gönderildiğinde [sürüm iş akışı](.github/workflows/release.yml) exe'yi, sağlama toplamlarını ve platform-tools lisans bildirimini yayımlar.

## Lisans

Capone ve betikler [MIT lisansı](LICENSE) ile dağıtılır. [Üçüncü taraf lisansları](THIRD_PARTY_NOTICES.md) gömülü araçları kapsar.
