# Capone handoff

[English README](README.en.md) · [Türkçe](DEVIR.md) · [Working conventions](AGENTS.md) · [Phone notes](BAKIM.en.md)

## Check first

As of 17 December 2026, 20:32 in Istanbul, [v0.2.0](https://github.com/suleyman-kara/capone/releases/tag/v0.2.0) was published and [WinGet PR #508814](https://github.com/microsoft/winget-pkgs/pull/508814) was open. The CLA and all ten validation steps passed. [Microsoft's bot](https://github.com/microsoft/winget-pkgs/pull/508814#issuecomment-7789764162) reported that moderator approval was required. No changes were requested. This is a snapshot. No persistent monitoring job was configured.

```powershell
gh pr view 508814 -R microsoft/winget-pkgs --json state,mergedAt,labels,reviews,comments,headRefOid
gh pr checks 508814 -R microsoft/winget-pkgs
winget show --id SuleymanKara.Capone --exact --source winget
```

- If open, read new comments on the existing PR. Report any requested action and link to the relevant comment. Avoid duplicate submissions.
- If merged, verify catalog availability separately. Share `winget install --id SuleymanKara.Capone --exact --source winget` only after `winget show` resolves the package. The lookup requires no installation.
- If closed, read the reason first. Email delivery depends on the user's subscription and [notification preferences](https://github.com/settings/notifications).

## Product and implementation

Capone was built to frame shots, record with the space bar and transfer files from a phone on a stand while documenting the [Suİz](https://github.com/suleyman-kara/Su-z) prototype. The target is a Samsung Galaxy A42 5G, SM-A426B, Android 12, One UI 4.1. Camera layouts vary.

- Tauri 2, Rust and WebView2. Plain HTML, CSS and JS in `app/ui/`. `app.js` decodes video with WebCodecs. `style.css` defines the night theme. `assets/` holds bundled fonts and the logo. The old Node live-view site was removed.
- In `app/src-tauri/src/`, `main.rs` handles commands and the detached window, `adb.rs` tracks devices, `scrcpy.rs` handles streaming and input, `wifi.rs` manages wireless connections, and `device.rs` reads battery, temperature, storage and recording status. `kayitlar.rs`, `bakim.rs` and `konsol.rs` implement the remaining tabs.
- Connect over USB initially and again after a phone reboot for wireless mode. Copy from `/sdcard/DCIM/Camera` into `Kayitlar/` in the repository or `%USERPROFILE%\Videos\Capone` elsewhere. The deletion guard compares sizes. Equal sizes cannot establish content equality.
- [PLAN.md](PLAN.md) records stages 0–7. v0.1.0 used the previous design. v0.2.0 includes the updated appearance, separate window, TR/EN support and the following changes.

| Step | Commit | Outcome and limitations |
|---|---|---|
| E1 | `4220131` | Maintenance requires an exact SM-A426B match for package operations. Rust rechecks each batch within the same device shell. Unknown models are blocked. Six simulated checks passed. |
| E2 | `d829a4d` | In `kamera_ac`, `video_noktasi` prefers Override over Physical in Android `wm size`. Portrait coordinates scale from (517,1200) at 720×1600 to (776,1800) at 1080×2400. Invalid dimensions skip the tap. |
| E3 | `6fdc7ca` | Bilingual READMEs and separate maintenance notes. |
| E4 | `fb0c80a` | 22 Rust tests, formatting, Clippy, [CI](https://github.com/suleyman-kara/capone/actions/runs/49904998857) and [release](https://github.com/suleyman-kara/capone/actions/runs/49905476790) passed. E1 and E2 were not retested on a physical phone. |

**Scope of protection** — `Temizle` and `GeriYukle` in `telefon.ps1` do not check the model. `paketler.json` includes the Play Store, Google Play services and update components. `Temizle` can reset the home screen layout. `Aktar -Sil` can delete previously copied files from the phone. Read the [maintenance notes](BAKIM.en.md). A script model check and testing more camera layouts are possible future work. No next stage has been approved.

## Build and release

Use Windows, Rust MSVC, Visual Studio C++ Build Tools and WebView2. Run from the repository root. Use `Kurulum` for a fresh clone or changed tools. `Paketle` overwrites the local executable.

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

- [araclar.json](araclar.json) pins Platform-Tools 37.0.3 and scrcpy-server 5.1 and their hashes. `build.rs` embeds all four required files in release builds when present. `gomulu.rs` extracts them to `%LOCALAPPDATA%\Capone\araclar` on first launch. Debug builds use local tools. `.\telefon.ps1 Capone` prefers the root executable and may show older code.
- Match the application version in `app/package.json`, `app/package-lock.json`, `app/src-tauri/Cargo.toml`, `Cargo.lock` and `tauri.conf.json`. After [CI](.github/workflows/ci.yml) succeeds and the user approves, push a matching `vX.Y.Z` tag to trigger the [release workflow](.github/workflows/release.yml). Manual dispatch produces a test artifact only.
- The unsigned v0.2.0 x64 GitHub release `Capone.exe` has SHA-256 `ec6adeaa304e6b976a505555b9963ec56dc929e29f22e9ff5425847b9c7a46d6`. Verify future downloaded release binaries against `SHA256SUMS.txt` using `Get-FileHash`. Local builds may have different hashes.

## WinGet files

The [four YAML files](winget/manifests/s/SuleymanKara/Capone/0.2.0/) matched the [fork commit](https://github.com/suleyman-kara/winget-pkgs/commit/ac41e92c2b84e2a41cf95b914fe542281e1e0551) byte for byte. Source branch `suleyman-kara/winget-pkgs:codex/capone-0.2.0`, target `microsoft/winget-pkgs:master`. Only the `manifests/` subtree belongs upstream. The local snapshot does not sync automatically.

Package `SuleymanKara.Capone`, type `portable`, x64, alias `capone`, default en-US, additional tr-TR, dependency `Microsoft.EdgeWebView2Runtime`. Schema 1.28.0 requires the `defaultLocale` capitalization in the English schema header. Validation used an unpacked WinGet 1.30.320 as WinGet was absent from PATH. The dependency was checked separately in Microsoft's repository. Microsoft's installation test passed. No local installation test was performed.

```powershell
winget validate --manifest winget/manifests/s/SuleymanKara/Capone/0.2.0
```

## Demo and sharing

The latest direction is a silent numbered interface walkthrough with cursor movement. The UI is illustrative and the balloon landscape is drawn in code. End with the logo, name and GitHub URL only. Omit production credits. Earlier Suİz footage and 3D experiments remain local. Nothing was posted to LinkedIn.

The [demo script](demo/uret.py) runs independently of the app build. Tested with Python 3.14. The `test` argument renders a preview. The remaining render commands produce silent 12.6-second H.264 MP4s and JPG covers in `Capone-LinkedIn/Demo/` at 1080×1080 and 1080×1350, 30 fps. They replace existing outputs with the same names.

```powershell
python -m venv demo/.venv
demo/.venv/Scripts/python.exe -m pip install -r demo/requirements.txt
demo/.venv/Scripts/python.exe demo/uret.py test
demo/.venv/Scripts/python.exe demo/uret.py
demo/.venv/Scripts/python.exe demo/uret.py en
```

Short LinkedIn draft

> An old phone, a space bar and a little code. 👀
>
> While wiring up Suİz, I kept reaching for my phone to check the framing and start or stop recording.
>
> So I turned my old phone into a camera I could control from my PC.
>
> I called it Capone. 🎩
>
> I open-sourced it in case someone else finds it useful.
>
> https://github.com/suleyman-kara/capone
>
> #OpenSource #Rust #Tauri #Suİz
