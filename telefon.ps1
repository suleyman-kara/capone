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
#   Capone'u tek dosya olarak derle (adb ve scrcpy içinde): repo kökünde Capone.exe oluşur:
#     powershell -ExecutionPolicy Bypass -File .\telefon.ps1 Paketle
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
    [ValidateSet("Kurulum", "Temizle", "GeriYukle", "Bilgi", "Capone", "Paketle", "Aktar", "PilTesti", "PilRaporu")]
    [string]$Islem,
    [switch]$Sil,
    [Parameter(Position = 1, ValueFromRemainingArguments = $true)]
    [string[]]$Paket
)

$ErrorActionPreference = "Stop"
$adb = Join-Path $PSScriptRoot "platform-tools\adb.exe"

if ($Islem -eq "Kurulum") {
    # Sürümler, adresler ve SHA-256 değerleri tek yerde: araclar.json (CI de aynı dosyayı kullanır).
    $araclar = Get-Content (Join-Path $PSScriptRoot "araclar.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    $pt = $araclar.platform_tools
    $sc = $araclar.scrcpy_server
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ptKlasor = Join-Path $PSScriptRoot "platform-tools"
    $kurulu = $null
    $ozellik = Join-Path $ptKlasor "source.properties"
    if ((Test-Path $adb) -and (Test-Path $ozellik)) {
        $satir = Select-String -Path $ozellik -Pattern '^Pkg\.Revision=(.+)$' | Select-Object -First 1
        if ($satir) { $kurulu = $satir.Matches[0].Groups[1].Value.Trim() }
    }
    if ($kurulu -ne $pt.surum) {
        $zip = Join-Path $env:TEMP "platform-tools_r$($pt.surum)-win.zip"
        Write-Host "Android Platform Tools $($pt.surum) indiriliyor (Google)..."
        Invoke-WebRequest $pt.url -OutFile $zip -UseBasicParsing
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $pt.sha256.ToUpper()) { Remove-Item $zip; throw "Platform Tools zip'inin SHA-256 değeri tutmadı, silindi." }
        if (Test-Path $ptKlasor) { Remove-Item $ptKlasor -Recurse -Force }
        Expand-Archive $zip -DestinationPath $PSScriptRoot -Force
        Remove-Item $zip
        $imza = Get-AuthenticodeSignature $adb
        if ($imza.Status -ne "Valid" -or $imza.SignerCertificate.Subject -notmatch "Google LLC") {
            Remove-Item $ptKlasor -Recurse -Force
            throw "adb.exe imzası doğrulanamadı, silindi."
        }
        Write-Host "ADB $($pt.surum) hazır (SHA-256 ve Google imzası doğrulandı)."
    } else { Write-Host "ADB $kurulu zaten var." }
    $jar = Join-Path $PSScriptRoot "app\src-tauri\resources\scrcpy-server"
    if (-not (Test-Path $jar) -or (Get-FileHash $jar -Algorithm SHA256).Hash -ne $sc.sha256.ToUpper()) {
        New-Item -ItemType Directory -Force (Split-Path $jar) | Out-Null
        Write-Host "scrcpy sunucusu v$($sc.surum) indiriliyor (GitHub)..."
        Invoke-WebRequest $sc.url -OutFile $jar -UseBasicParsing
        if ((Get-FileHash $jar -Algorithm SHA256).Hash -ne $sc.sha256.ToUpper()) { Remove-Item $jar; throw "scrcpy sunucusunun SHA-256 değeri tutmadı, silindi." }
        Write-Host "scrcpy sunucusu hazır (SHA-256 doğrulandı)."
    } else { Write-Host "scrcpy sunucusu zaten var." }
    if (-not (Test-Path "$env:USERPROFILE\.cargo\bin\cargo.exe")) { Write-Host "Not: Capone'u derlemek için Rust (rustup) ve MSVC Build Tools gerekli. Bkz. PLAN.md" -ForegroundColor Yellow }
    return
}

if (-not (Test-Path $adb)) { throw "adb.exe bulunamadı: $adb. Önce: .\telefon.ps1 Kurulum" }

# Paket ve ayar listesi Capone ile ortak: paketler.json
$Liste = Get-Content (Join-Path $PSScriptRoot "paketler.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$Paketler = @($Liste.gruplar | ForEach-Object { $_.paketler })
$Ayarlar = @($Liste.ayarlar)   # her biri: tablo, anahtar, temiz (temizlik değeri), varsayilan

function Invoke-Adb { & $adb @args 2>&1 | ForEach-Object { "$_".Trim() } }

function Test-Baglanti {
    $durum = (Invoke-Adb get-state) -join ""
    if ($durum -ne "device") {
        throw "Telefon hazır değil (durum: $durum). Kabloyu, USB hata ayıklamayı ve telefondaki izin penceresini kontrol et."
    }
}

if ($Islem -eq "Paketle") {
    $kok = Join-Path $PSScriptRoot "app\src-tauri"
    $cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"
    if (-not (Test-Path $cargo)) { throw "Rust kurulu değil. Bkz. PLAN.md" }
    foreach ($f in "platform-tools\adb.exe", "platform-tools\AdbWinApi.dll", "platform-tools\AdbWinUsbApi.dll", "app\src-tauri\resources\scrcpy-server") {
        if (-not (Test-Path (Join-Path $PSScriptRoot $f))) { throw "$f yok. Önce: .\telefon.ps1 Kurulum" }
    }
    Write-Host "Capone sürüm derlemesi (birkaç dakika sürer)..."
    Push-Location $kok; try { & $cargo build --release --features tauri/custom-protocol; if ($LASTEXITCODE) { throw "Derleme başarısız" } } finally { Pop-Location }
    $hedef = Join-Path $PSScriptRoot "Capone.exe"
    Copy-Item (Join-Path $kok "target\release\capone.exe") $hedef -Force
    Write-Host ("Hazır: {0} ({1:N1} MB). Tek dosya; başka bir bilgisayara kopyalanabilir." -f $hedef, ((Get-Item $hedef).Length / 1MB))
    return
}

if ($Islem -eq "Capone") {
    $kok = Join-Path $PSScriptRoot "app\src-tauri"
    $exe = @((Join-Path $PSScriptRoot "Capone.exe"), (Join-Path $kok "target\release\capone.exe"), (Join-Path $kok "target\debug\capone.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1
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
        # Samsung bazı korumalı paketleri "Success" dedikten sonra geri getirir: hâlâ yüklü olanları devre dışı bırak
        Start-Sleep -Seconds 2
        $yuklu = Invoke-Adb shell pm list packages | ForEach-Object { $_ -replace '^package:', '' }
        foreach ($p in $liste | Where-Object { $yuklu -contains $_ }) {
            $r = (Invoke-Adb shell pm disable-user --user 0 $p) -join " "
            if ($r -match "disabled") { $ok--; Write-Host "$p : kaldırılamadı, devre dışı bırakıldı" -ForegroundColor Cyan }
        }
        Write-Host "Kaldırılan paket: $ok / $($liste.Count) (uyarılar zaten kaldırılmış olanlar olabilir)"
        if (-not $Paket) {
            Invoke-Adb shell svc wifi disable | Out-Null
            Invoke-Adb shell svc bluetooth disable | Out-Null
            Invoke-Adb shell svc data disable | Out-Null
            Invoke-Adb shell cmd connectivity airplane-mode enable | Out-Null
            Invoke-Adb shell cmd uimode night yes | Out-Null
            Invoke-Adb shell pm clear com.sec.android.app.launcher | Out-Null  # boş TikTok/Lazada simgelerini temizler
            foreach ($a in $Ayarlar) { Invoke-Adb shell settings put $a.tablo $a.anahtar $a.temiz | Out-Null }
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
            Invoke-Adb shell pm enable --user 0 $p | Out-Null
            if ($r -match "installed for user") { $ok++ } else { Write-Host "$p : $r" -ForegroundColor Yellow }
        }
        Write-Host "Geri yüklenen paket: $ok / $($liste.Count)"
        if (-not $Paket) {
            Invoke-Adb shell cmd connectivity airplane-mode disable | Out-Null
            Invoke-Adb shell svc wifi enable | Out-Null
            Invoke-Adb shell svc bluetooth enable | Out-Null
            Invoke-Adb shell cmd uimode night no | Out-Null
            foreach ($a in $Ayarlar) { Invoke-Adb shell settings put $a.tablo $a.anahtar $a.varsayilan | Out-Null }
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
