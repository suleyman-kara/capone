# Capone devir notları

[Türkçe ana sayfa](README.md) · [English](DEVIR.en.md) · [Çalışma kuralları](AGENTS.md) · [Telefon notları](BAKIM.md)

## İlk kontrol

17 Aralık 2026, 20.32 Türkiye saati itibarıyla [v0.2.0](https://github.com/suleyman-kara/capone/releases/tag/v0.2.0) yayımlandı. [WinGet PR #508814](https://github.com/microsoft/winget-pkgs/pull/508814) açık. CLA ve 10 doğrulama adımı başarılı. [Microsoft botu](https://github.com/microsoft/winget-pkgs/pull/508814#issuecomment-7789764162) moderatör onayı gerektiğini bildirdi. Bekleyen düzeltme talebi yoktu. Bu bir anlık kayıttır. Sohbet dışında çalışan bir izleme görevi kurulmadı.

```powershell
gh pr view 508814 -R microsoft/winget-pkgs --json state,mergedAt,labels,reviews,comments,headRefOid
gh pr checks 508814 -R microsoft/winget-pkgs
winget show --id SuleymanKara.Capone --exact --source winget
```

- Açıkken aynı PR'daki yeni yorumları incele. Kullanıcıdan işlem bekleniyorsa ilgili yorumu ve istenen değişikliği aktar. Yeni PR açma.
- Birleşirse katalogda görünmesini ayrıca doğrula. `winget show` paketi bulduktan sonra kurulum komutunu `winget install --id SuleymanKara.Capone --exact --source winget` olarak paylaşabilirsin. Kontrol için kurulum gerekmez.
- Kapanmışsa önce gerekçeyi oku. GitHub bildirimleri kullanıcının aboneliğine ve [bildirim ayarlarına](https://github.com/settings/notifications) bağlıdır.

## Ürün ve teknik kararlar

Capone, [Suİz](https://github.com/suleyman-kara/Su-z) prototipinin çekimlerinde telefon standdayken kadrajı bilgisayardan izlemek, boşluk tuşuyla kayıt almak ve dosyaları aktarmak için geliştirildi. Hedef Samsung Galaxy A42 5G, SM-A426B, Android 12, One UI 4.1. Diğer telefonlardaki kamera arayüzleri değişebilir.

- Tauri 2, Rust ve WebView2. `app/ui/` düz HTML, CSS ve JS içerir. `app.js` canlı görüntüyü WebCodecs ile çözer. `style.css` “Gece çekimi” temasını, `assets/` yerel yazı tiplerini ve logoyu içerir. Eski Node canlı görüntü sitesi kaldırıldı.
- `app/src-tauri/src/main.rs` komutları ve ayrı pencereyi, `adb.rs` cihaz takibini, `scrcpy.rs` görüntü ve kontrolü, `wifi.rs` kablosuz bağlantıyı yönetir. `device.rs` pil, sıcaklık, alan ve kayıt durumunu okur. `kayitlar.rs`, `bakim.rs` ve `konsol.rs` diğer sekmeleri uygular.
- İlk bağlantı USB. Kablosuz kullanımda telefon yeniden başlatıldıktan sonra tekrar USB gerekir. Kaynak `/sdcard/DCIM/Camera`. Hedef repoda `Kayitlar/` veya dışarıda `%USERPROFILE%\Videos\Capone`. Silme koruması dosya boyutuna dayanır. Aynı boyut içerik eşitliğini kanıtlamaz.
- [PLAN.md](PLAN.md) aşama 0–7'yi kaydeder. v0.1.0 eski tasarımdır. v0.2.0 yeni görünümü, ayrı pencereyi, TR/EN dil desteğini ve aşağıdaki E adımlarını içerir.

| Adım | Commit | Sonuç ve sınırlar |
|---|---|---|
| E1 | `4220131` | Bakım sekmesinde yalnızca tam SM-A426B eşleşmesi paket işlemlerini açar. Rust her grubu aynı cihaz kabuğunda yeniden denetler. Bilinmeyen model kapalıdır. Altı simülasyon geçti. |
| E2 | `d829a4d` | `kamera_ac` içinde `video_noktasi` Android `wm size` çıktısında önce Override, sonra Physical boyutunu kullanır. Dikey 720×1600 için (517,1200), 1080×2400 için (776,1800). Geçersiz boyutta dokunmaz. |
| E3 | `6fdc7ca` | İki dilde README ve ayrı bakım belgeleri. |
| E4 | `fb0c80a` | 22 Rust testi, biçim denetimi, Clippy, [CI](https://github.com/suleyman-kara/capone/actions/runs/49904998857) ve [yayın](https://github.com/suleyman-kara/capone/actions/runs/49905476790) geçti. E1 ve E2 gerçek telefonda yeniden denenmedi. |

**Önemli sınır** — `telefon.ps1` içindeki `Temizle` ve `GeriYukle` model denetimi yapmaz. `paketler.json` Play Store, Google Play Hizmetleri ve güncelleme bileşenlerini içerir. `Temizle` ayrıca ana ekran düzenini sıfırlayabilir. `Aktar -Sil` önceki aktarımları da silebilir. [Bakım belgesini](BAKIM.md) oku. Betik için model denetimi eklemek ve farklı kamera düzenlerini sınamak olası gelecek işlerdir. Henüz onaylanmış bir sonraki aşama yok.

## Derleme ve dağıtım

Windows, Rust MSVC, Visual Studio C++ Build Tools ve WebView2 kullan. Komutlar depo kökünden çalışır. `Kurulum` ilk klonda veya araç değiştiğinde gerekir. `Paketle` mevcut yerel exe'nin üzerine yazar.

```powershell
.\telefon.ps1 Kurulum
Push-Location app/src-tauri
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked
cargo build --locked
Pop-Location
.\telefon.ps1 Paketle
```

- [araclar.json](araclar.json) Platform-Tools 37.0.3 ve scrcpy-server 5.1 sürümlerini ve özetlerini sabitler. `build.rs` gerekli dört dosya varsa release derlemesine gömer. `gomulu.rs` ilk açılışta `%LOCALAPPDATA%\Capone\araclar` altına çıkarır. Debug derleme yerel araçları kullanır. `.\telefon.ps1 Capone` önce kökteki exe'yi açabildiği için son debug değişikliklerini göstermeyebilir.
- Sürüm değişince `app/package.json`, `app/package-lock.json`, `app/src-tauri/Cargo.toml`, `Cargo.lock` ve `tauri.conf.json` içindeki uygulama sürümünü eşleştir. [CI](.github/workflows/ci.yml) geçtikten ve kullanıcı onayladıktan sonra eşleşen `vX.Y.Z` etiketi [yayını](.github/workflows/release.yml) tetikler. Elle çalıştırılan iş akışı yalnızca deneme çıktısı üretir.
- İmzasız v0.2.0 x64 `Capone.exe` için GitHub'daki SHA-256 değeri `ec6adeaa304e6b976a505555b9963ec56dc929e29f22e9ff5425847b9c7a46d6`. Yeni sürümde indirilen yayın dosyasını `Get-FileHash` ve `SHA256SUMS.txt` ile doğrula. Yerel derlemenin özeti farklı olabilir.

## WinGet dosyaları

[Gönderilen dört YAML](winget/manifests/s/SuleymanKara/Capone/0.2.0/) ile [fork commit'i](https://github.com/suleyman-kara/winget-pkgs/commit/ac41e92c2b84e2a41cf95b914fe542281e1e0551) birebir eşleşti. Kaynak dal `suleyman-kara/winget-pkgs:codex/capone-0.2.0`, hedef `microsoft/winget-pkgs:master`. Microsoft deposuna yalnızca `manifests/` altındaki yolu taşı. Capone'daki dosyalar anlık kopyadır, eşitleme otomatik değildir.

Paket `SuleymanKara.Capone`, tür `portable`, mimari x64, komut `capone`, varsayılan en-US, ek dil tr-TR, bağımlılık `Microsoft.EdgeWebView2Runtime`. Şema 1.28.0. İngilizce dosyasının şema satırında `defaultLocale` büyük L ile yazılır. WinGet 1.30.320 geçici olarak açılarak doğrulandı. Bilgisayarda PATH üzerinde kurulu değildi. Bağımlılık Microsoft deposunda ayrıca kontrol edildi. Yerel kurulum testi yapılmadı, Microsoft'un kurulum testi geçti.

```powershell
winget validate --manifest winget/manifests/s/SuleymanKara/Capone/0.2.0
```

## Demo ve paylaşım

Son tercih örnekteki sessiz, numaralı ve imleç odaklı arayüz animasyonudur. Ekran temsili, balon manzarası kodla çizilir. Kapanışta yalnızca logo, ad ve GitHub adresi bulunur. Üretim kredisi ekleme. Önceki Suİz görüntülü ve 3B denemeler yerelde kalır. LinkedIn paylaşımı yapılmadı.

[Demo betiği](demo/uret.py) uygulamanın derlemesinden bağımsızdır. Python 3.14 ile denendi. `test` önizleme, diğer komutlar 12,6 saniyelik sessiz H.264 MP4 ve JPG üretir. Çıktılar `Capone-LinkedIn/Demo/` içinde 1080×1080 ve 1080×1350, 30 fps. Aynı adlı çıktılar yenilenir.

```powershell
python -m venv demo/.venv
demo/.venv/Scripts/python.exe -m pip install -r demo/requirements.txt
demo/.venv/Scripts/python.exe demo/uret.py test
demo/.venv/Scripts/python.exe demo/uret.py
demo/.venv/Scripts/python.exe demo/uret.py en
```

LinkedIn için kısa ve kişisel taslak

> Eski bir telefon, bir boşluk tuşu ve biraz kod. 👀
>
> Suİz çekimlerinde devre kurarken sürekli telefona uzanıp kadrajı kontrol etmek, kaydı başlatıp durdurmak biraz uğraştırıyordu.
>
> Ben de eski telefonumu bilgisayarımdan yönetebileceğim bir kameraya dönüştürdüm.
>
> Adını da Capone koydum. 🎩
>
> Belki başkasının da işine yarar diye açık kaynak olarak paylaştım.
>
> https://github.com/suleyman-kara/capone
>
> #OpenSource #Rust #Tauri #Suİz
