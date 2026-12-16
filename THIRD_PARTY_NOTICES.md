# Üçüncü taraf bileşenler / Third-party components

Capone'un kendi kaynak kodu MIT lisanslıdır (bkz. [LICENSE](LICENSE)). Sürüm derlemesi (`Capone.exe`) aşağıdaki bileşenleri **değiştirmeden** içine gömer ve ilk açılışta `%LOCALAPPDATA%\Capone\araclar\` altına çıkarır. Bu dosyalar repoda bulunmaz; `.\telefon.ps1 Kurulum` ya da CI onları resmi kaynaklarından indirip doğrular.

Capone's own source code is MIT licensed (see [LICENSE](LICENSE)). The release build (`Capone.exe`) embeds the components below **unmodified** and extracts them to `%LOCALAPPDATA%\Capone\araclar\` on first run. They are not stored in this repository; `.\telefon.ps1 Kurulum` or CI downloads and verifies them from their official sources.

| Bileşen / Component | Dosyalar / Files | Kaynak / Source | Lisans / License |
|---|---|---|---|
| Android SDK Platform-Tools (adb) | `adb.exe`, `AdbWinApi.dll`, `AdbWinUsbApi.dll` | https://developer.android.com/tools/releases/platform-tools | Apache License 2.0 and others; full text in the package's `NOTICE.txt` (shipped with each release) |
| scrcpy server (Genymobile) | `scrcpy-server` | https://github.com/Genymobile/scrcpy | Apache License 2.0 |

## Yazı tipleri / Fonts

Arayüz aşağıdaki yazı tiplerini **değiştirmeden** kullanır. Dosyalar ve lisans metinleri repoda `app/ui/assets/fonts/` altındadır ve exe'ye gömülür; internetten yüklenmez.

The user interface uses the fonts below **unmodified**. The files and their license texts are in this repository under `app/ui/assets/fonts/` and are embedded in the exe; nothing is loaded from the internet.

| Yazı tipi / Font | Dosya / File | Kaynak / Source | Lisans / License |
|---|---|---|---|
| Big Shoulders Display | `BigShouldersDisplay.ttf` | https://github.com/xotypeco/big_shoulders (via https://github.com/google/fonts) | SIL Open Font License 1.1 (`OFL-BigShouldersDisplay.txt`) |
| IBM Plex Sans | `IBMPlexSans.ttf` | https://github.com/IBM/plex (via https://github.com/google/fonts) | SIL Open Font License 1.1, Reserved Font Name "Plex" (`OFL-IBMPlexSans.txt`) |

Android is a trademark of Google LLC. Samsung and Galaxy are trademarks of Samsung Electronics Co., Ltd. Capone is not affiliated with or endorsed by Google, Samsung or Genymobile.

Rust ve JavaScript bağımlılıklarının (Tauri, tokio, serde, chrono…) lisansları `Cargo.lock` ve `app/package-lock.json` içindeki paketlerin kendi lisanslarıdır (çoğunlukla MIT / Apache-2.0).
