[Türkçe](README.md) · **English**

# Capone

Control an Android phone on a stand from Windows. Frame your shot over USB or Wi-Fi, press the space bar to start recording, and copy new photos and videos to your PC.

**[Download Capone.exe](https://github.com/suleyman-kara/capone/releases/latest)** · [Galaxy A42 maintenance notes](BAKIM.en.md) · [MIT license](LICENSE)

[![CI](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml/badge.svg)](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml)

## Make your first recording

You'll need Windows 10 or 11 with WebView2 and a USB data cable. The portable executable includes ADB and the [scrcpy](https://github.com/Genymobile/scrcpy) server. You can start recording without installing an app on the phone or removing any packages.

1. Download `Capone.exe` and `SHA256SUMS.txt` from the [latest release](https://github.com/suleyman-kara/capone/releases/latest). The executable is unsigned, so SmartScreen may show a warning. Open PowerShell in your download folder and compare the result below with the `Capone.exe` entry in `SHA256SUMS.txt`. If they differ, don't run the file.

   ```powershell
   Get-FileHash .\Capone.exe -Algorithm SHA256
   ```

2. On the phone, enable **Developer options → USB debugging**. Connect the cable, unlock the phone and authorize your PC.
3. Run `Capone.exe`. In **Live**, select **Video mode**. Check that the camera switched to video. Press `Space` to start recording and again to stop. `Esc` goes back.
4. Choose **Recordings → Copy new files to PC**. Capone copies files from `DCIM/Camera` into daily folders under `%USERPROFILE%\Videos\Capone`. When run from the repository, it uses `Kayitlar\` instead.

**For wireless shooting**, connect the PC and phone to the same local network. With USB still connected, choose **Live → Switch to Wi-Fi**. Unplug the cable once connected. After restarting the phone, reconnect over USB once.

## During a shoot

| Tab | What you can do |
|---|---|
| **Live** | Click the preview to tap the phone. Move the preview to a separate window that can stay on top. Choose 30 fps or 15 fps to save power. Turn off the phone display while streaming. |
| **Recordings** | See which files are on the PC, copy a selection or cancel a transfer. Before deleting from the phone, Capone asks for confirmation and checks the size of the PC copy again. |
| **Maintenance** | Check battery health, estimated recording time left and 12-hour battery and temperature charts. Compare current power settings with camera and default values. |
| **Console** | Run presets or your own `adb shell` commands. View live output, command history and the application log. |

The timer also tracks recordings started on the phone. Battery temperature warnings turn yellow at 40 °C and red at 43 °C. While recording, Capone warns when estimated recording time left drops below an hour and raises an alarm below ten minutes.

Use **TR/EN** in the top bar to switch languages. Capone remembers your choice.

## Phone compatibility

**If you use v0.1.0** — This release lacks the model check and uses a fixed tap position for video. Avoid package cleanup on any phone other than the SM-A426B.

Capone was built for a **Samsung Galaxy A42 5G (SM-A426B)** running Android 12. The video button scales a portrait tap position to the screen resolution. If your camera layout differs, click the video tab in the live preview.

> **Package cleanup is optional.** In Maintenance, package removal and restoration are available only on the SM-A426B. The list includes the Google Play Store and Google Play services. See the [device-specific notes and PowerShell commands](BAKIM.en.md).

## Building from source

The [development handoff](DEVIR.en.md) covers release history, the WinGet submission and demo generation.

Install Rust (MSVC toolchain) and Visual Studio C++ Build Tools on Windows. Run these commands from the repository root.

```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Kurulum
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Paketle
```

`Kurulum` downloads the versions pinned in [araclar.json](araclar.json) and verifies the SHA-256 hashes and Google's signature on ADB. `Paketle` creates `Capone.exe` in the repository root. On first launch, the tools are extracted to `%LOCALAPPDATA%\Capone\araclar`.

The [Tauri 2 and Rust app](app/src-tauri/) embeds the [HTML, CSS and JavaScript interface](app/ui/). Run `cargo build` in `app/src-tauri` after UI changes. The [development plan](PLAN.md) covers the project stages in Turkish.

[CI](.github/workflows/ci.yml) checks formatting, Clippy warnings, tests and tool versions. To release, match the versions in `Cargo.toml` and `tauri.conf.json`. Pushing a matching `vX.Y.Z` tag triggers the [release workflow](.github/workflows/release.yml) to publish the executable, checksums and platform-tools notice.

## License

Capone and the scripts are available under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for the bundled tools.
