# araclar.json'da sabitlenen adb (platform-tools) ve scrcpy-server sürümlerini yayıncıların en yeni
# kararlı sürümleriyle karşılaştırır. Daha yenisi varsa GitHub Actions uyarısı (::warning::) verir.
# İş akışını hiçbir zaman başarısız kılmaz: ağ hatası da yalnızca uyarıdır.
# Yerelde: powershell -File .github\surum-denetimi.ps1 [-AraclarYolu baska.json]
param([string]$AraclarYolu = (Join-Path $PSScriptRoot "..\araclar.json"))

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$araclar = Get-Content $AraclarYolu -Raw -Encoding UTF8 | ConvertFrom-Json
$eski = 0

function Uyar([string]$metin) { Write-Host "::warning title=Araç sürümü::$metin" }

# 1) Android SDK Platform-Tools: Google'ın SDK deposu, yalnızca kararlı kanal (channel-0).
try {
    [xml]$depo = (Invoke-WebRequest "https://dl.google.com/android/repository/repository2-3.xml" -UseBasicParsing).Content
    $kararli = $null; $onizleme = $null
    foreach ($p in $depo.DocumentElement.SelectNodes("remotePackage[@path='platform-tools']")) {
        $r = $p.revision
        $s = [version]("{0}.{1}.{2}" -f $r.major, $r.minor, $r.micro)
        $kanal = $p.SelectSingleNode("channelRef").GetAttribute("ref")
        if ($kanal -eq "channel-0") { if (-not $kararli -or $s -gt $kararli) { $kararli = $s } }
        elseif (-not $onizleme -or $s -gt $onizleme) { $onizleme = $s }
    }
    if (-not $kararli) { throw "depoda kararlı platform-tools bulunamadı" }
    $sabit = [version]$araclar.platform_tools.surum
    Write-Host "Platform-Tools: sabit $sabit, en yeni kararlı $kararli$(if ($onizleme -and $onizleme -gt $kararli) { " (önizleme: $onizleme)" })"
    if ($kararli -gt $sabit) {
        Uyar "Android Platform-Tools $kararli çıktı (araclar.json: $sabit). URL ve SHA-256 değerini güncelle."
        $eski++
    }
} catch { Uyar "Platform-Tools sürümü denetlenemedi: $($_.Exception.Message)" }

# 2) scrcpy: GitHub'daki son sürüm (taslak ve ön sürümler hariç).
try {
    $basliklar = @{ "User-Agent" = "capone-ci"; "Accept" = "application/vnd.github+json" }
    if ($env:GH_TOKEN) { $basliklar["Authorization"] = "Bearer $env:GH_TOKEN" }
    $son = Invoke-RestMethod "https://api.github.com/repos/Genymobile/scrcpy/releases/latest" -Headers $basliklar
    $enYeni = [version]($son.tag_name.TrimStart("v"))
    $sabit = [version]$araclar.scrcpy_server.surum
    Write-Host "scrcpy-server: sabit $sabit, en yeni $enYeni"
    if ($enYeni -gt $sabit) {
        Uyar "scrcpy $enYeni çıktı (araclar.json: $sabit). araclar.json ile scrcpy.rs'teki SUNUCU_SURUMU birlikte güncellenmeli; protokol değişikliklerini kontrol et."
        $eski++
    }
} catch { Uyar "scrcpy sürümü denetlenemedi: $($_.Exception.Message)" }

if ($eski -eq 0) { Write-Host "Araç sürümleri güncel." }
exit 0
