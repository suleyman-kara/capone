[Türkçe](README.md) · **English**

# Capone

Capone is a small Windows app that turns an old Android phone on a stand into a camera you control from your PC. It talks to the phone over USB or Wi-Fi with ADB: you see the phone's screen live, take photos and start or stop recordings, copy recordings to the PC safely, and keep the phone in "camera mode" (no apps, no network, low battery drain).

It was built for a Samsung Galaxy A42 5G (SM-A426B) used only as a camera, but most of it works with any Android phone that has USB debugging on. Nothing is installed on the phone.

[![CI](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml/badge.svg)](https://github.com/suleyman-kara/capone/actions/workflows/ci.yml)

## Features

| | |
|---|---|
| Connection | Detects the phone the moment it's plugged in or unplugged, and recovers on its own if adb stops |
| Status bar | Connection, battery, temperature (yellow at 40 °C, red at 43 °C), free space and estimated recording time left |
| Live view | The phone's screen at 30 fps with low latency, or 15 fps in battery saver mode. Clicking the picture taps the phone |
| Separate window | Opens the phone screen in its own borderless window that keeps the phone's aspect ratio and can stay on top |
| Camera controls | Photo mode, video mode, **shoot / start-stop recording** (`Space`), back (`Esc`), home, wake |
| Recordings | Photos and videos on the phone, grouped by day, showing which ones are already on the PC. **Copy new files to PC** shows progress, speed and time left, and can be cancelled |
| Safe delete | Deletes from the phone only after the PC copy's size is checked again right before deleting, and always asks first |
| Wi-Fi | **Switch to Wi-Fi** while on USB, then unplug the cable. **Turn off Wi-Fi** goes back to USB |
| Maintenance: cleanup | A list of 132 packages ([`paketler.json`](paketler.json)) in groups, each removed for the current user only and restorable at any time |
| Maintenance: settings | Current power settings next to camera and default values. **Apply camera settings**, **Restore defaults**, **Reset home screen**, **Restart phone** |
| Maintenance: battery | Battery health, voltage, capacity, time on battery, mAh used and top consumers, plus a battery test |
| Charts | Battery and temperature for the last 12 hours, measured once a minute while Capone is open |
| Alerts | A warning band when the phone heats up or recording space runs low, with an alarm and a taskbar flash at critical levels |
| Console | Runs `adb shell` commands with live output, presets and history. Commands that delete or change settings ask first |
| Language | Turkish and English. Picked from the Windows language on first launch; switch any time with the TR/EN button in the top bar |

The live view uses the server part of the open-source [scrcpy](https://github.com/Genymobile/scrcpy) project. It runs on the phone only while streaming and is cleaned up afterwards.

## Download

1. Get `Capone.exe` and `SHA256SUMS.txt` from the [Releases](https://github.com/suleyman-kara/capone/releases) page.
2. Check the file in PowerShell and compare the result with the line for `Capone.exe` in `SHA256SUMS.txt`:

   ```powershell
   Get-FileHash .\Capone.exe -Algorithm SHA256
   ```

3. Run it. adb and the scrcpy server are built in and unpacked to `%LOCALAPPDATA%\Capone\araclar\` on first launch. You only need Windows 10/11 with WebView2 (already there on current Windows).

The exe isn't code-signed, so SmartScreen may say "Windows protected your PC" the first time. Choose **More info → Run anyway**.

On the phone, turn on **Developer options → USB debugging**, connect the cable and allow the PC when the phone asks. Recordings are copied to `%USERPROFILE%\Videos\Capone\`, in one folder per day.

## Building from source

You need Rust (MSVC toolchain) and the Visual Studio C++ Build Tools. From the repo root in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Kurulum
powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Paketle
```

`Kurulum` downloads adb and the scrcpy server at the versions pinned in [`araclar.json`](araclar.json) and checks their SHA-256 hashes and adb's Google signature. `Paketle` builds a single `Capone.exe` in the repo root. The app itself lives in [`app/`](app/) (Tauri 2 + Rust, with a plain HTML/JS interface).

CI runs `cargo fmt --check`, `cargo clippy -D warnings` and `cargo test` on every push, and warns when a newer platform-tools or scrcpy release is out. Tagged versions (`v*`) are built and published by [`release.yml`](.github/workflows/release.yml).

The phone setup notes and the `telefon.ps1` command reference are in the [Turkish README](README.md).

## License

Capone and the scripts in this repo are released under the [MIT License](LICENSE). For the licenses of adb and the scrcpy server bundled in `Capone.exe`, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
