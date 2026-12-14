# Galaxy A42 5G (SM-A426B) - kamera telefonu temizlik / geri yükleme script'i
#
# Kullanım (telefon USB ile bağlı, USB hata ayıklama açık olmalı):
#   Temizle (paketleri kaldır + pil ayarlarını uygula):
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Temizle
#   Her şeyi geri yükle (paketler + ayarlar):
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 GeriYukle
#   Sadece bazı paketleri geri yükle:
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 GeriYukle com.android.vending com.samsung.android.messaging
#   Cihaz ve batarya bilgisi:
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Bilgi
#   İlk kurulum (ADB ve scrcpy sunucusunu indirir, imza/hash doğrular):
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Kurulum
#   Capone masaüstü uygulamasını aç (canlı görüntü ve kontrol):
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Capone
#   Yeni kayıtları PC'ye aktar (Kayitlar\YYYY-AA-GG\), -Sil ile aktarılanları telefondan siler:
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Aktar
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Aktar -Sil
#   Bekleme tüketimi testi: istatistikleri sıfırla, kabloyu çıkar, bir süre bekle, sonra raporu al:
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 PilTesti
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 PilRaporu
#
# Paketler "pm uninstall --user 0" ile kaldırılır: sistemden silinmez, sadece kullanıcıdan gizlenir.
# Fabrika ayarlarına sıfırlamak her şeyi otomatik olarak geri getirir.

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet("Kurulum", "Temizle", "GeriYukle", "Bilgi", "Capone", "Aktar", "PilTesti", "PilRaporu")]
    [string]$Islem,
    [switch]$Sil,
    [Parameter(Position = 1, ValueFromRemainingArguments = $true)]
    [string[]]$Paket
)

$ErrorActionPreference = "Stop"
$adb = Join-Path $PSScriptRoot "platform-tools\adb.exe"
$ScrcpySurum = "5.1"
$ScrcpySha256 = "7adb82c9634e015df3b34d7eef44a2a0fde4cd2a5d302a886e438e47f15c1739"

if ($Islem -eq "Kurulum") {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    if (-not (Test-Path $adb)) {
        $zip = Join-Path $env:TEMP "platform-tools-latest-windows.zip"
        Write-Host "Android Platform Tools indiriliyor (Google)..."
        Invoke-WebRequest "https://dl.google.com/android/repository/platform-tools-latest-windows.zip" -OutFile $zip -UseBasicParsing
        Expand-Archive $zip -DestinationPath $PSScriptRoot -Force
        Remove-Item $zip
        $imza = Get-AuthenticodeSignature $adb
        if ($imza.Status -ne "Valid" -or $imza.SignerCertificate.Subject -notmatch "Google LLC") {
            Remove-Item (Join-Path $PSScriptRoot "platform-tools") -Recurse -Force
            throw "adb.exe imzası doğrulanamadı, silindi."
        }
        Write-Host "ADB hazır (Google imzası geçerli)."
    } else { Write-Host "ADB zaten var." }
    $jar = Join-Path $PSScriptRoot "app\src-tauri\resources\scrcpy-server"
    if (-not (Test-Path $jar) -or (Get-FileHash $jar -Algorithm SHA256).Hash -ne $ScrcpySha256.ToUpper()) {
        New-Item -ItemType Directory -Force (Split-Path $jar) | Out-Null
        Write-Host "scrcpy sunucusu v$ScrcpySurum indiriliyor (GitHub)..."
        Invoke-WebRequest "https://github.com/Genymobile/scrcpy/releases/download/v$ScrcpySurum/scrcpy-server-v$ScrcpySurum" -OutFile $jar -UseBasicParsing
        if ((Get-FileHash $jar -Algorithm SHA256).Hash -ne $ScrcpySha256.ToUpper()) { Remove-Item $jar; throw "scrcpy sunucusunun SHA-256 değeri tutmadı, silindi." }
        Write-Host "scrcpy sunucusu hazır (SHA-256 doğrulandı)."
    } else { Write-Host "scrcpy sunucusu zaten var." }
    if (-not (Test-Path "$env:USERPROFILE\.cargo\bin\cargo.exe")) { Write-Host "Not: Capone'u derlemek için Rust (rustup) ve MSVC Build Tools gerekli. Bkz. PLAN.md" -ForegroundColor Yellow }
    return
}

if (-not (Test-Path $adb)) { throw "adb.exe bulunamadı: $adb. Önce: .\telefon.ps1 Kurulum" }

$Paketler = @(
    # Facebook / Microsoft / Netflix / diğer üçüncü taraf
    "com.facebook.katana"
    "com.facebook.appmanager"
    "com.facebook.services"
    "com.facebook.system"
    "com.microsoft.appmanager"
    "com.microsoft.skydrive"
    "com.netflix.mediaclient"
    "com.netflix.partner.activation"
    "com.hiya.star"
    "com.aura.oobe.samsung.gl"
    "com.diotek.sec.lookup.dictionary"
    # Google uygulamaları
    "com.android.chrome"
    "com.google.android.apps.maps"
    "com.google.android.apps.tachyon"
    "com.google.android.gm"
    "com.google.android.youtube"
    "com.google.android.googlequicksearchbox"
    "com.google.android.gms.location.history"
    "com.google.android.apps.turbo"
    "com.google.android.as"
    "com.google.android.projection.gearhead"
    "com.google.ar.core"
    "com.google.audio.hearing.visualization.accessibility.scribe"
    "com.google.android.feedback"
    "com.google.android.printservice.recommendation"
    "com.google.android.apps.carrier.carrierwifi"
    "com.android.bips"
    "com.android.bookmarkprovider"
    "com.android.providers.partnerbookmarks"
    "com.sec.android.app.chromecustomizations"
    "com.android.dreams.basic"
    "com.android.dreams.phototable"
    "com.android.egg"
    # Bixby / Samsung Free / öneriler
    "com.samsung.android.app.spage"
    "com.samsung.android.app.settings.bixby"
    "com.samsung.android.bixbyvision.framework"
    "com.samsung.android.visionintelligence"
    "com.samsung.android.rubin.app"
    "com.samsung.android.smartsuggestions"
    "com.samsung.android.app.galaxyfinder"
    "com.samsung.android.smartface"
    # Oyun, AR emoji, çıkartmalar, AR doodle
    "com.samsung.android.game.gamehome"
    "com.samsung.android.game.gametools"
    "com.samsung.android.game.gos"
    "com.samsung.android.aremoji"
    "com.samsung.android.aremojieditor"
    "com.samsung.android.arzone"
    "com.samsung.android.ardrawing"
    "com.samsung.android.livestickers"
    "com.samsung.android.stickercenter"
    "com.sec.android.mimage.avatarstickers"
    "com.samsung.android.app.camera.sticker.facearavatar.preload"
    "com.sec.android.autodoodle.service"
    "com.snap.camerakit.plugin.v1"
    # Samsung hesap, bulut, mağaza, ödeme, Pass
    "com.osp.app.signin"
    "com.samsung.android.scloud"
    "com.samsung.android.mobileservice"
    "com.sec.android.app.samsungapps"
    "com.samsung.android.themestore"
    "com.samsung.android.samsungpass"
    "com.samsung.android.samsungpassautofill"
    "com.samsung.android.spayfw"
    "com.sec.android.app.billing"
    "com.samsung.android.kidsinstaller"
    "com.samsung.android.app.watchmanagerstub"
    "com.samsung.android.mateagent"
    "com.samsung.android.service.health"
    # Telemetri, uzaktan güncelleme, push, reklam/analiz
    "com.sec.android.diagmonagent"
    "com.samsung.android.dqagent"
    "com.samsung.android.svcagent"
    "com.sec.android.soagent"
    "com.wssyncmldm"
    "com.sec.spp.push"
    "com.samsung.android.knox.analytics.uploader"
    "com.samsung.android.knox.pushmanager"
    "com.samsung.android.tadownloader"
    "com.samsung.android.beaconmanager"
    "com.samsung.android.ipsgeofence"
    "com.samsung.android.location"
    "com.samsung.android.mapsagent"
    "com.samsung.android.app.omcagent"
    "com.samsung.aasaservice"
    # Bağlantı/paylaşım servisleri
    "com.samsung.android.mdx"
    "com.samsung.android.mdx.kit"
    "com.samsung.android.mdecservice"
    "com.samsung.android.mcfds"
    "com.samsung.android.mcfserver"
    "com.samsung.android.hdmapp"
    "com.samsung.android.smartmirroring"
    "com.samsung.android.privateshare"
    "com.samsung.android.app.simplesharing"
    "com.sec.android.easyMover.Agent"
    "com.samsung.android.smartswitchassistant"
    # Gereksiz arayüz parçaları
    "com.samsung.android.app.appsedge"
    "com.samsung.android.app.taskedge"
    "com.samsung.android.app.clipboardedge"
    "com.samsung.android.dynamiclock"
    "com.samsung.android.da.daagent"
    "com.samsung.android.appseparation"
    "com.samsung.knox.securefolder"
    "com.sec.android.app.fm"
    "com.sec.android.widgetapp.webmanual"
    "com.sec.android.widgetapp.easymodecontactswidget"
    "com.samsung.android.app.reminder"
    # A: Güvenli ekstralar
    "com.samsung.android.fmm"
    "com.samsung.android.forest"
    "com.samsung.android.app.sharelive"
    "com.samsung.android.aware.service"
    "com.samsung.android.smartcallprovider"
    "com.samsung.android.callbgprovider"
    "com.sec.android.easyonehand"
    "com.sec.android.app.magnifier"
    "com.samsung.android.service.stplatform"
    "com.samsung.android.service.peoplestripe"
    "com.samsung.android.app.updatecenter"
    "com.samsung.android.easysetup"
    "com.google.android.syncadapters.calendar"
    "com.google.android.syncadapters.contacts"
    "com.google.android.tts"
    # B: Mesajlar ve takvim
    "com.samsung.android.messaging"
    "com.samsung.rcs"
    "com.samsung.android.calendar"
    # C: Google Play Store
    "com.android.vending"
    # D: Google Play Hizmetleri ve bağlı Google servisleri
    "com.google.android.as.oss"
    "com.google.android.apps.restore"
    "com.google.android.partnersetup"
    "com.google.android.onetimeinitializer"
    "com.google.android.configupdater"
    "com.google.android.gms"
    "com.google.android.gsf"
    # Kurulum sihirbazı bildirimi ("App updates are ready")
    "com.google.android.setupwizard"
    # İnternet gelince TikTok/Lazada gibi uygulamaları otomatik yükleyen liste (uygulama ekranındaki boş simgeler)
    "android.autoinstalls.config.samsung"
)

# Pil ayarları: [tablo, anahtar, temizlik değeri, varsayılan değer]
$Ayarlar = @(
    @("global", "mobile_data",                        "0",   "1"),
    @("secure", "location_mode",                      "0",   "3"),
    @("global", "window_animation_scale",             "0.5", "1.0"),
    @("global", "transition_animation_scale",         "0.5", "1.0"),
    @("global", "animator_duration_scale",            "0.5", "1.0"),
    @("system", "haptic_feedback_enabled",            "0",   "1"),
    @("global", "adaptive_battery_management_enabled","1",   "1"),
    @("global", "auto_time",                          "0",   "1"),
    @("global", "auto_time_zone",                     "0",   "1"),
    @("global", "protect_battery",                    "1",   "0")
)

function Invoke-Adb { & $adb @args 2>&1 | ForEach-Object { "$_".Trim() } }

function Test-Baglanti {
    $durum = (Invoke-Adb get-state) -join ""
    if ($durum -ne "device") {
        throw "Telefon hazır değil (durum: $durum). Kabloyu, USB hata ayıklamayı ve telefondaki izin penceresini kontrol et."
    }
}

if ($Islem -eq "Capone") {
    $kok = Join-Path $PSScriptRoot "app\src-tauri"
    $exe = @("target\release\capone.exe", "target\debug\capone.exe") | ForEach-Object { Join-Path $kok $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($exe) { Start-Process $exe; Write-Host "Capone açıldı: $exe"; return }
    $cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"
    if (-not (Test-Path $cargo)) { throw "Capone henüz derlenmemiş ve Rust kurulu değil. Bkz. PLAN.md" }
    Write-Host "Capone derleniyor (ilk sefer birkaç dakika sürer)..."
    Push-Location $kok; try { & $cargo run } finally { Pop-Location }
    return
}

Test-Baglanti

switch ($Islem) {
    "Aktar" {
        $hedef = Join-Path $PSScriptRoot "Kayitlar"
        $kaynak = "/sdcard/DCIM/Camera"
        $satirlar = Invoke-Adb shell "cd $kaynak 2>/dev/null && for f in *; do [ -f `"`$f`" ] && stat -c '%n|%s|%Y' `"`$f`"; done"
        $dosyalar = $satirlar | Where-Object { $_ -match '\|' } | ForEach-Object {
            $p = $_ -split '\|'
            [pscustomobject]@{ Ad = $p[0]; Boyut = [int64]$p[1]; Gun = ([DateTimeOffset]::FromUnixTimeSeconds([int64]$p[2])).LocalDateTime.ToString("yyyy-MM-dd") }
        }
        if (-not $dosyalar) { Write-Host "Telefonda kayıt yok."; break }
        $i = 0; $kopya = 0; $silinen = 0
        foreach ($f in $dosyalar) {
            $i++
            $klasor = Join-Path $hedef $f.Gun
            $yerel = Join-Path $klasor $f.Ad
            New-Item -ItemType Directory -Force $klasor | Out-Null
            $var = (Test-Path $yerel) -and ((Get-Item $yerel).Length -eq $f.Boyut)
            if (-not $var) {
                Write-Host ("[{0}/{1}] {2} ({3:N1} MB)" -f $i, $dosyalar.Count, $f.Ad, ($f.Boyut / 1MB))
                & $adb pull -a "$kaynak/$($f.Ad)" $yerel | Out-Null
                $var = (Test-Path $yerel) -and ((Get-Item $yerel).Length -eq $f.Boyut)
                if ($var) { $kopya++ } else { Write-Host "  HATA: $($f.Ad) kopyalanamadı" -ForegroundColor Red; continue }
            }
            if ($Sil -and $var) {
                $yol = "$kaynak/$($f.Ad)"
                Invoke-Adb shell "rm `"$yol`" && content delete --uri content://media/external/file --where `"_data='$yol'`"" | Out-Null
                $silinen++
            }
        }
        Write-Host "Bitti: $kopya yeni dosya kopyalandı$(if ($Sil) { ", $silinen dosya telefondan silindi" }). Klasör: $hedef"
    }
    "PilTesti" {
        Invoke-Adb shell dumpsys batterystats --reset | Out-Null
        Write-Host "Pil istatistikleri sıfırlandı."
        Write-Host "Şimdi kabloyu çıkar, telefonu kilitle ve en az birkaç saat (ideal: bir gece) kendi haline bırak."
        Write-Host "Sonra tekrar bağlayıp çalıştır: .\telefon.ps1 PilRaporu"
    }
    "PilRaporu" {
        $txt = Invoke-Adb shell dumpsys batterystats
        $ozet = $txt | Select-String -Pattern "^\s*Time on battery:|^\s*Time on battery screen off:|^\s*Discharge:|^\s*Screen off discharge:|^\s*Screen on discharge:" | ForEach-Object { $_.Line.Trim() }
        Write-Host "== Kablo çıkarıldıktan sonra"; $ozet | ForEach-Object { Write-Host "  $_" }
        $uidAd = @{}
        Invoke-Adb shell pm list packages -U | ForEach-Object {
            if ($_ -match '^package:(\S+) uid:(\d+)') {
                $u = [int]$Matches[2]
                $k = if ($u -ge 10000) { "u0a{0}" -f ($u - 10000) } else { "$u" }
                if (-not $uidAd.ContainsKey($k)) { $uidAd[$k] = $Matches[1] } else { $uidAd[$k] += ", " + $Matches[1] }
            }
        }
        $sistem = @{ "0" = "çekirdek (root)"; "1000" = "Android sistemi"; "1001" = "telefon/radyo"; "1013" = "medya sunucusu"; "1041" = "ses sunucusu"; "1046" = "medya codec"; "1047" = "kamera sunucusu"; "1036" = "log" }
        $blok = $false; $satir = 0
        Write-Host "== En çok pil harcayanlar (mAh)"
        foreach ($l in $txt) {
            if ($l -match "Estimated power use") { $blok = $true; continue }
            if (-not $blok) { continue }
            if ($l -match '^\s*$') { break }
            if ($l -match '^\s*(screen|cpu|camera|audio|mobile_radio|wifi|bluetooth|idle|wakelock|sensors|video|flashlight|gnss): ([\d.]+)') { Write-Host ("  [genel] {0,-14} {1}" -f $Matches[1], $Matches[2]); continue }
            if ($l -match '^\s*UID (\S+): ([\d.]+)' -and $satir -lt 12) {
                $ad = if ($sistem[$Matches[1]]) { $sistem[$Matches[1]] } elseif ($uidAd[$Matches[1]]) { $uidAd[$Matches[1]] } else { $Matches[1] }
                Write-Host ("  {0,8}  {1}" -f $Matches[2], $ad); $satir++
            }
        }
    }
    "Temizle" {
        $liste = if ($Paket) { $Paket } else { $Paketler }
        $ok = 0
        foreach ($p in $liste) {
            $r = (Invoke-Adb shell pm uninstall --user 0 $p) -join " "
            if ($r -match "Success") { $ok++ } else { Write-Host "$p : $r" -ForegroundColor Yellow }
        }
        Write-Host "Kaldırılan paket: $ok / $($liste.Count) (uyarılar zaten kaldırılmış olanlar olabilir)"
        if (-not $Paket) {
            Invoke-Adb shell svc wifi disable | Out-Null
            Invoke-Adb shell svc bluetooth disable | Out-Null
            Invoke-Adb shell svc data disable | Out-Null
            Invoke-Adb shell cmd connectivity airplane-mode enable | Out-Null
            Invoke-Adb shell cmd uimode night yes | Out-Null
            Invoke-Adb shell pm clear com.sec.android.app.launcher | Out-Null  # boş TikTok/Lazada simgelerini temizler
            foreach ($a in $Ayarlar) { Invoke-Adb shell settings put $a[0] $a[1] $a[2] | Out-Null }
            foreach ($perm in "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION") {
                Invoke-Adb shell pm revoke com.sec.android.app.camera $perm | Out-Null
            }
            Write-Host "Pil ayarları uygulandı: uçak modu, Wi-Fi/Bluetooth/mobil veri/konum kapalı, karanlık mod, animasyonlar 0.5, titreşim kapalı."
            Write-Host "Not: Otomatik saat kapatıldı. Saati telefonda Ayarlar > Genel yönetim > Tarih ve saat bölümünden elle kontrol et."
        }
    }
    "GeriYukle" {
        $liste = if ($Paket) { $Paket } else { $Paketler }
        $ok = 0
        foreach ($p in $liste) {
            $r = (Invoke-Adb shell cmd package install-existing --user 0 $p) -join " "
            if ($r -match "installed for user") { $ok++ } else { Write-Host "$p : $r" -ForegroundColor Yellow }
        }
        Write-Host "Geri yüklenen paket: $ok / $($liste.Count)"
        if (-not $Paket) {
            Invoke-Adb shell cmd connectivity airplane-mode disable | Out-Null
            Invoke-Adb shell svc wifi enable | Out-Null
            Invoke-Adb shell svc bluetooth enable | Out-Null
            Invoke-Adb shell cmd uimode night no | Out-Null
            foreach ($a in $Ayarlar) { Invoke-Adb shell settings put $a[0] $a[1] $a[3] | Out-Null }
            Write-Host "Ayarlar varsayılana döndü. Telefonu yeniden başlatman önerilir: platform-tools\adb.exe reboot"
        }
    }
    "Bilgi" {
        Invoke-Adb shell getprop ro.product.model
        Invoke-Adb shell getprop ro.build.display.id
        Invoke-Adb shell dumpsys battery | Select-String -Pattern "level:|status:|health:|voltage:|temperature:|mSavedBatteryUsage|mSavedBatteryAsoc|mSavedBatteryMaxTemp"
        Invoke-Adb shell dumpsys batterystats | Select-String -Pattern "Estimated battery capacity|learned battery capacity"
        $sayi = (Invoke-Adb shell pm list packages).Count
        Write-Host "Yüklü paket sayısı: $sayi"
    }
}
