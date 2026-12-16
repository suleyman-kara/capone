[Türkçe](BAKIM.md) · **English** · [Capone](README.en.md)

# Galaxy A42 5G maintenance notes

These notes describe one **SM-A426B** set up offline on 14 December 2026 for use as a dedicated camera. You can record with Capone without making any of these changes.

> **Caution** — The list includes Google Play services, the Play Store and software update components. Removing packages can erase app data. Capone's Maintenance tab checks the model, but `telefon.ps1` does not. Check the phone with `.\telefon.ps1 Bilgi` and back up your data before making changes.

## Phone

| Item | Value |
|---|---|
| Model | Samsung Galaxy A42 5G (**SM-A426B**) |
| OS | Android 12 (API 31), One UI 4.1 |
| Build | SP1A.210812.016.A426BXXS7DXF1 |
| CSC | THL (Thailand) |
| Display | 720 × 1600 |
| SIM | None |

## Battery snapshot

| Reading | Value | Notes |
|---|---|---|
| Android health | Good (health = 2) | Overall system assessment |
| Design capacity | 5,000 mAh | |
| Estimated capacity | 4,860 mAh | First estimate after reset, subject to change |
| Usage counter | 108492 | Possibly about 1,085 full cycles |
| Highest recorded temperature | 53.6 °C | |
| Battery date entry | 28 January 2021 | |
| `*#0228#` screen | Voltage only | No ASOC or BSOH reading on this model |

The initial capacity estimate looked good despite the high usage counter. To check real-world performance, observe the charge level during continuous video recording. The original test plan called for starting at 100% and watching for uneven discharge or shutdowns at 20–30%. Use `.\telefon.ps1 Bilgi` for current readings.

## Changes made

### 1. Package removal

The installed count fell from 390 to 258. The command `pm uninstall --user 0` removes packages for Android user 0. Packages on the system partition remain there. See [paketler.json](paketler.json) for the current list.

| Group | Examples |
|---|---|
| Third party | Facebook and background services, OneDrive, Link to Windows, Netflix, Hiya, Aura, dictionary |
| Google apps | Chrome, Maps, YouTube, Gmail, Meet/Duo, Assistant, Android Auto, ARCore, Live Caption, print services |
| Google infrastructure | **Google Play services, Play Store**, Services Framework, sync, text-to-speech, setup wizard |
| Bixby and suggestions | Bixby, Samsung Free, Bixby Vision, Smart Suggestions, Finder |
| Games and AR | Game Launcher, Game Booster, GOS, AR Emoji, AR Zone, stickers, AR Doodle, Snapchat lenses |
| Samsung accounts and services | Samsung account, Cloud, Galaxy Store, Themes, Pay, Pass, Health, Find My Mobile |
| Diagnostics and updates | Usage reports, FOTA updates, push services, ad and location tracking |
| Connectivity and sharing | Smart View, Quick Share, Smart Switch, continuity services, SmartThings |
| Interface | Edge panels, Secure Folder, Dual Messenger, dynamic lock screen, FM radio, magnifier, one-handed mode |
| Communication | Samsung Messages, RCS, Calendar, Reminder, Smart Call |

The phone retained Camera and its services, Gallery, photo and video editing, My Files, MTP, the keyboard, Settings, Phone, Contacts, Device Care, WebView and Knox.

### 2. Power settings

| Setting | Before | After |
|---|---|---|
| Airplane mode | Off | On, no SIM |
| Wi-Fi and Bluetooth | On | Off |
| Mobile data | On | Off |
| Location | Off | Off |
| Camera location permission | Granted | Revoked |
| Dark mode | Off | On |
| Animation scales | 1× | 0.5× |
| Touch vibration | On | Off |
| Adaptive battery | Unknown | On |
| Screen timeout | 30 seconds | 30 seconds |
| Auto brightness | On | On |

### 3. Date and time

The offline phone showed 23 June 2024, which would have affected photo timestamps. Its clock was set from the PC to 14 December 2026 (Istanbul, GMT+3). Automatic time was disabled. Check periodically for drift.

### 4. Notifications and empty icons

Removing the Google setup wizard stopped the app update notification. Removing `android.autoinstalls.config.samsung` and resetting the launcher cleared the TikTok and Lazada placeholders. The remaining icons were My Files, Phone, Camera, Gallery, Clock, Contacts and Settings.

### 5. Charge limit

Samsung's **Protect battery** setting capped charging at 85%. The setting is under **Settings → Battery and device care → Battery → More battery settings → Protect battery**.

### 6. Standby test

1. Charge to 85% with a wall adapter.
2. Run `.\telefon.ps1 PilTesti` to reset battery statistics. Unplug the phone, lock it and leave it overnight.
3. Reconnect and run `.\telefon.ps1 PilRaporu` to see time on battery, estimated consumption and top consumers.

The first measurement on 14 December included camera use. Over 2 hours 39 minutes, estimated use was 1,220 mAh, including 492 mAh for the camera app, 75 mAh for the camera server and 159 mAh for the display. Background services accounted for a few mAh.

## Files

- [telefon.ps1](telefon.ps1) uses [araclar.json](araclar.json) for tool downloads. `platform-tools/` and `Kayitlar/` are local folders.
- [Removal log](kaldirma_log.txt) and pre-cleanup lists of [system](paketler_sistem.txt), [third-party](paketler_3parti.txt) and [disabled](paketler_kapali.txt) packages document this setup.
- [Application source](app/), [workflows](.github/) and [development plan](PLAN.md) cover the desktop app.

## PowerShell commands

Run `Kurulum` as described in [Building from source](README.en.md#building-from-source). Open PowerShell at the repository root. Phone operations require USB debugging and an authorized PC.

| Command | Effect |
|---|---|
| `.\telefon.ps1 Bilgi` | Show model, build, battery readings and package count. |
| `.\telefon.ps1 Capone` | Look for the executable in the repository root first. Build and launch if no compiled copy exists. |
| `.\telefon.ps1 Aktar` | Copy new recordings to the PC. |
| `.\telefon.ps1 Aktar -Sil` | **Delete files from the phone** when a same-size PC copy exists, including previous transfers. |
| `.\telefon.ps1 PilTesti` | Reset battery statistics. |
| `.\telefon.ps1 PilRaporu` | Show consumption since the last reset. |
| `.\telefon.ps1 Temizle` | Remove or disable listed packages, apply power settings and reset the home screen layout. |
| `.\telefon.ps1 GeriYukle` | Attempt to restore listed packages and apply the script's default settings. |
| `.\telefon.ps1 GeriYukle com.android.vending com.samsung.android.messaging` | Attempt to restore only the Play Store and Samsung Messages. |

## Restoring packages

`GeriYukle` can re-enable packages still present on the device. It cannot recover deleted app data, a previous home screen layout or personalized settings. A factory reset erases user data.

## Transferring photos

Use Capone's **Recordings** tab or `.\telefon.ps1 Aktar`. The script skips existing same-size copies and writes to `Kayitlar\YYYY-MM-DD\`. For manual transfer over USB, select **File transfer** on the phone and browse to **This PC → Galaxy A42 5G → Phone → DCIM → Camera**.

## Limitations of this setup

- Features that rely on Google Play services may stop working.
- Camera Fun mode and AR effects are unavailable.
- Software updates are disabled even when online.
- USB debugging was left on. Disable it in Developer options when you no longer need the connection.
