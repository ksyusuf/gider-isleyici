<#
.SYNOPSIS
  gider-isleyici (yayındaki Web App) için push + deploy güncelleme betiği.

.DESCRIPTION
  1. Açıklamanın ve hardcoded son deploy tarihinin kontrolünü yapar.
  2. clasp girişini kontrol eder; oturum yoksa `clasp login` başlatır.
  3. En güncel versiyonlu dağıtımı seçer.
  4. `clasp push` ile kodu yükler.
  5. Kullanıcıdan 'onay' bekler.
  6. `clasp deploy -i <id>` ile yeni versiyon basar.
  7. Sonucu doğrular.

.PARAMETER Aciklama
  Dağıtım açıklaması. CLI'dan verilmezse betik içerisindeki $DEPLOY_ACIKLAMASI kullanılır.

.PARAMETER DeploymentId
  Verilirse otomatik seçim yerine bu dağıtım güncellenir.
#>
param(
  [string]$Aciklama = "",
  [string]$DeploymentId = ""
)

# ==============================================================================
# DAĞITIM VE DOĞRULAMA AYARLARI (Her deploy öncesi güncellenmelidir)
# ==============================================================================
# Format: "yyyy-MM-dd HH:mm"
$SON_DEPLOY_ZAMANI = "2026-12-08 13:27"
# Elle düzenleme yaparken açıklama buraya yazılabilir
$DEPLOY_ACIKLAMASI = "Kategorizasyon v2: 29 kategori (Kategoriler sekmesi), Olay/Büyük Alım, firma adayları, A1 tablo düzeni, Kandiller, Analiz; retry 2-4 dk aşamaları; 413 kalıcı hata"
# ==============================================================================

$ACIKLAMA_MAX_KARAKTER = 200
Set-Location -LiteralPath $PSScriptRoot

try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  $OutputEncoding = [System.Text.Encoding]::UTF8
} catch { }

# --- Temiz Hata Çıkış Fonksiyonu ----------------------------------------------
function Cikis-Hata {
  param(
    [string]$Baslik,
    [string[]]$Detaylar
  )
  Write-Host ""
  Write-Host " [HATA] $Baslik" -ForegroundColor Red
  if ($Detaylar) {
    Write-Host " --------------------------------------------------" -ForegroundColor DarkGray
    foreach ($satir in $Detaylar) {
      Write-Host "  $satir" -ForegroundColor Yellow
    }
    Write-Host " --------------------------------------------------" -ForegroundColor DarkGray
  }
  Write-Host ""
  exit 1
}

# --- 0) Açıklama ve Tarih Doğrulama -------------------------------------------
if ([string]::IsNullOrWhiteSpace($Aciklama)) {
  $Aciklama = $DEPLOY_ACIKLAMASI
}

if ([string]::IsNullOrWhiteSpace($Aciklama)) {
  Cikis-Hata -Baslik "Dağıtım açıklaması zorunludur ve boş bırakılamaz!" -Detaylar @(
    "Çözüm 1: powershell -File .\deploy.ps1 -Aciklama 'Değişiklik özeti'",
    "Çözüm 2: deploy.ps1 içindeki `$DEPLOY_ACIKLAMASI alanını doldurun."
  )
}

$simdi = Get-Date
$simdi = $simdi.AddSeconds(-$simdi.Second).AddMilliseconds(-$simdi.Millisecond)
[datetime]$deployTarihi = [datetime]::MinValue
$formatGecerli = [datetime]::TryParseExact(
  $SON_DEPLOY_ZAMANI.Trim(),
  "yyyy-MM-dd HH:mm",
  [System.Globalization.CultureInfo]::InvariantCulture,
  [System.Globalization.DateTimeStyles]::None,
  [ref]$deployTarihi
)

if (-not $formatGecerli) {
  Cikis-Hata -Baslik "`$SON_DEPLOY_ZAMANI formatı geçersiz!" -Detaylar @(
    "Beklenen Biçim : yyyy-MM-dd HH:mm (Örnek: 2026-11-11 14:30)",
    "Mevcut Değer   : $SON_DEPLOY_ZAMANI"
  )
}

if ($simdi -lt $deployTarihi.AddMinutes(1)) {
  Cikis-Hata -Baslik "Son deploy zamanının üzerinden en az 1 dakika geçmelidir!" -Detaylar @(
    "Kayıtlı Tarih : $SON_DEPLOY_ZAMANI",
    "Şimdiki Zaman: $($simdi.ToString('yyyy-MM-dd HH:mm'))"
  )
}

# --- Yardımcı Fonksiyonlar ----------------------------------------------------
function Clasp-Calistir {
  param([string[]]$Argumanlar)
  $cikti = & clasp @Argumanlar 2>&1 | ForEach-Object { $_.ToString() }
  $script:ClaspKod = $LASTEXITCODE
  return ($cikti -join "`n")
}

function Aciklama-Hazirla {
  param([string]$Metin)
  $Metin = ($Metin -replace "\s+", " ").Trim().TrimStart("/").Trim()
  if ($Metin.Length -gt $ACIKLAMA_MAX_KARAKTER) {
    Write-Host ("Uyarı: Açıklama {0} karakter, {1} karaktere kırpıldı." -f $Metin.Length, $ACIKLAMA_MAX_KARAKTER) -ForegroundColor Yellow
    $Metin = $Metin.Substring(0, $ACIKLAMA_MAX_KARAKTER - 3).TrimEnd() + "..."
  }
  return $Metin
}

function Dagitimlari-Al {
  $metin = Clasp-Calistir @("list-deployments")
  if ($script:ClaspKod -ne 0 -or $metin -match "invalid_grant|invalid_rapt|not logged in|login") {
    return @{ Hata = $true; Metin = $metin; Liste = @() }
  }
  $liste = @()
  foreach ($satir in ($metin -split "`n")) {
    if ($satir -match "(AKfy[\w-]+)\s+@(HEAD|\d+)") {
      $liste += [pscustomobject]@{
        Id       = $Matches[1]
        Versiyon = $Matches[2]
        Satir    = $satir.Trim()
      }
    }
  }
  return @{ Hata = $false; Metin = $metin; Liste = $liste }
}

# --- 1) Giriş kontrolü --------------------------------------------------------
Write-Host "`n==> clasp girişi ve dağıtımlar kontrol ediliyor..." -ForegroundColor Cyan
$sonuc = Dagitimlari-Al
if ($sonuc.Hata) {
  Write-Host "Oturum yok ya da süresi dolmuş. clasp login başlatılıyor..." -ForegroundColor Yellow
  & clasp login
  if ($LASTEXITCODE -ne 0) { Cikis-Hata -Baslik "clasp login işlemi tamamlanamadı." }
  $sonuc = Dagitimlari-Al
  if ($sonuc.Hata) { Cikis-Hata -Baslik "Giriş sonrası da dağıtımlar alınamadı." -Detaylar @($sonuc.Metin) }
}

# --- 2) Hedef dağıtımı seç ---------------------------------------------------
Write-Host "Mevcut dağıtımlar:" -ForegroundColor Cyan
$sonuc.Liste | ForEach-Object { Write-Host "  $($_.Satir)" }

$versiyonlular = @($sonuc.Liste | Where-Object { $_.Versiyon -ne "HEAD" })
if ($DeploymentId) {
  $hedef = $sonuc.Liste | Where-Object { $_.Id -eq $DeploymentId } | Select-Object -First 1
  if (-not $hedef) { Cikis-Hata -Baslik "Belirtilen DeploymentId listede bulunamadı: $DeploymentId" }
} else {
  if ($versiyonlular.Count -eq 0) {
    Cikis-Hata -Baslik "Versiyonlu (yayındaki) dağıtım bulunamadı. Webhook URL'i değişmesin diye otomatik dağıtım oluşturulmadı."
  }
  $hedef = $versiyonlular | Sort-Object { [int]$_.Versiyon } -Descending | Select-Object -First 1
}
Write-Host "==> Güncellenecek dağıtım: $($hedef.Id) (@$($hedef.Versiyon))" -ForegroundColor Green

# --- 3) Push -------------------------------------------------------------------
Write-Host "==> clasp push..." -ForegroundColor Cyan
& clasp push -f
if ($LASTEXITCODE -ne 0) { Cikis-Hata -Baslik "clasp push başarısız oldu." }

# --- 4) Onay ve deploy ---------------------------------------------------------
$Aciklama = Aciklama-Hazirla $Aciklama

Write-Host "`n================== DAĞITIM ÖZETİ ==================" -ForegroundColor Magenta
Write-Host " Hedef ID     : $($hedef.Id) (@$($hedef.Versiyon))"
Write-Host " Deploy Zamanı: $SON_DEPLOY_ZAMANI"
Write-Host " Açıklama     : $Aciklama ($($Aciklama.Length) karakter)"
Write-Host "====================================================`n"

$onay = Read-Host "Dağıtımı (deploy) onaylamak için 'onay' yazın"
if ($onay.Trim() -ne "onay") {
  Write-Host "`n[İPTAL] İşlem kullanıcı tarafından durduruldu ('onay' yazılmadı).`n" -ForegroundColor Yellow
  exit 0
}

Write-Host "==> clasp deploy -i $($hedef.Id)..." -ForegroundColor Cyan
& clasp deploy -i $hedef.Id -d $Aciklama
if ($LASTEXITCODE -ne 0) { Cikis-Hata -Baslik "clasp deploy başarısız oldu." }

# --- 5) Doğrulama -------------------------------------------------------------
Write-Host "==> Güncel dağıtımlar:" -ForegroundColor Cyan
$son = Dagitimlari-Al
$son.Liste | ForEach-Object { Write-Host "  $($_.Satir)" }
$guncel = $son.Liste | Where-Object { $_.Id -eq $hedef.Id } | Select-Object -First 1
if ($guncel -and $guncel.Versiyon -ne $hedef.Versiyon) {
  Write-Host "Başarılı: $($hedef.Id) @$($hedef.Versiyon) -> @$($guncel.Versiyon)" -ForegroundColor Green
} else {
  Write-Host "Uyarı: Versiyon numarası değişmedi görünüyor; Apps Script editöründen kontrol edin." -ForegroundColor Yellow
}
Write-Host "Not: kurulumKomutlar() yalnızca komut listesi değiştiyse çalıştırılmalıdır.`n"