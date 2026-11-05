@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Nexus E-Commerce - VNPAY ^& Ngrok One-Click Launcher
powershell -NoProfile -ExecutionPolicy Bypass -Command "$argsList = '%*'; Invoke-Expression (([System.IO.File]::ReadAllLines('%~f0', [System.Text.Encoding]::UTF8) | Select-Object -Skip 9) -join \"`n\")"
echo %* | findstr /I "\-\-check" >nul && exit /b 0
echo.
pause
exit /b 0

$ErrorActionPreference = "Stop"
$projectRoot = Get-Location
$forceLocal = $argsList -match "--local"
$isCheckMode = $argsList -match "--check"

Write-Host "============================================================================" -ForegroundColor Cyan
Write-Host "   NEXUS E-COMMERCE AUCTION - VNPAY SANDBOX & NGROK ONE-CLICK LAUNCHER      " -ForegroundColor Cyan
Write-Host "============================================================================" -ForegroundColor Cyan
Write-Host ""

$ngrokUrl = $null

function Get-NgrokPublicUrl {
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:4040/api/tunnels" -Method Get -TimeoutSec 2 -ErrorAction Stop
        $httpsTunnel = $res.tunnels | Where-Object { $_.proto -eq "https" } | Select-Object -First 1
        if ($httpsTunnel) {
            return $httpsTunnel.public_url
        }
    } catch {
        return $null
    }
    return $null
}

# 1. Kiem tra Ngrok da duoc cai dat tren may chua
Write-Host "[1/5] Kiem tra cong cu Ngrok..." -ForegroundColor Yellow

if ($forceLocal) {
    Write-Host "  -> Ban dang chon tham so '--local': Bo qua Ngrok, su dung che do Localhost." -ForegroundColor Cyan
    $ngrokCmd = $null
} else {
    $ngrokCmd = Get-Command ngrok -ErrorAction SilentlyContinue
}

if (-not $ngrokCmd) {
    if (-not $forceLocal) {
        Write-Host "  [WARN] May tinh nay chua cai dat 'ngrok'." -ForegroundColor Yellow
        Write-Host "  -> Tu dong chuyen sang che do LOCALHOST DIRECT MODE (khong can Ngrok)!" -ForegroundColor Cyan
    }
} else {
    Write-Host "  -> Da tim thay Ngrok tai: $($ngrokCmd.Source)" -ForegroundColor Green
}

# 2. Kiem tra Ngrok Tunnel cong 8083 hoac tu dong Fallback sang Localhost
Write-Host ""
Write-Host "[2/5] Cau hinh duong dan thanh toan VNPAY (Ngrok / Localhost Fallback)..." -ForegroundColor Yellow

if ($ngrokCmd) {
    $ngrokUrl = Get-NgrokPublicUrl

    if ($ngrokUrl) {
        Write-Host "  -> Ngrok Tunnel dang hoat dong san: $ngrokUrl" -ForegroundColor Green
    } else {
        Write-Host "  -> Ngrok chua bat. Dang tu dong mo cua so 'ngrok http 8083'..." -ForegroundColor Cyan
        Start-Process -FilePath "cmd.exe" -ArgumentList "/k title Nexus Ngrok Tunnel (Port 8083) && ngrok http 8083" -WindowStyle Normal

        Write-Host "  -> Dang doi Ngrok cap ten mien HTTPS (toi da 12 giay)..." -ForegroundColor Gray
        for ($i = 1; $i -le 12; $i++) {
            Start-Sleep -Seconds 1
            $ngrokUrl = Get-NgrokPublicUrl
            if ($ngrokUrl) { break }
        }
    }

    if (-not $ngrokUrl) {
        Write-Host ""
        Write-Host "  [WARN] Khong lay duoc Public URL tu Ngrok (co the chua dang ky tai khoan / authtoken)." -ForegroundColor Yellow
        Write-Host "  -> HE THONG TU DONG CHUYEN SANG CHE DO LOCALHOST DIRECT MODE!" -ForegroundColor Cyan
    }
}

if ($ngrokUrl) {
    $runMode    = "NGROK PUBLIC TUNNEL (Webhook IPN + Return URL)"
    $returnUrl  = "$ngrokUrl/api/v1/payments/vnpay/return"
    $webhookUrl = "$ngrokUrl/api/v1/payments/vnpay/ipn"
    $inspector  = "http://127.0.0.1:4040"
} else {
    $runMode    = "LOCALHOST DIRECT MODE (Khong can Ngrok / Tu dong xac nhan qua Return URL)"
    $returnUrl  = "http://localhost:8083/api/v1/payments/vnpay/return"
    $webhookUrl = "Tu dong xu ly dong bo qua Return URL Fallback (handleVnPayReturn -> handleVnPayIpn)"
    $inspector  = "Khong su dung (Chay truc tiep qua localhost:8083)"
}

Write-Host ""
Write-Host "  +------------------------------------------------------------------------+" -ForegroundColor DarkCyan
Write-Host "  | Che do chay    : $runMode" -ForegroundColor Green
Write-Host "  | Return URL     : $returnUrl" -ForegroundColor White
Write-Host "  | Webhook (IPN)  : $webhookUrl" -ForegroundColor White
Write-Host "  | Web Inspector  : $inspector" -ForegroundColor Cyan
Write-Host "  +------------------------------------------------------------------------+" -ForegroundColor DarkCyan

# 3. Tu dong dong bo VNPAY_RETURN_URL vao cac file .env
Write-Host ""
Write-Host "[3/5] Tu dong cap nhat VNPAY_RETURN_URL vao cac file .env..." -ForegroundColor Yellow

if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
    Write-Host "  -> Da khoi tao file .env tu .env.example" -ForegroundColor Gray
}
if (-not (Test-Path "services/commerce-service/.env") -and (Test-Path "services/commerce-service/.env.example")) {
    Copy-Item "services/commerce-service/.env.example" "services/commerce-service/.env"
    Write-Host "  -> Da khoi tao file services/commerce-service/.env tu .env.example" -ForegroundColor Gray
}

$envFiles = @(".env", ".env.local", "services/commerce-service/.env")
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

foreach ($file in $envFiles) {
    if (Test-Path $file) {
        $fullPath = (Resolve-Path $file).Path
        $content = [System.IO.File]::ReadAllText($fullPath, [System.Text.Encoding]::UTF8)
        if ($content -match "VNPAY_RETURN_URL=") {
            $content = $content -replace "VNPAY_RETURN_URL=.*", "VNPAY_RETURN_URL=$returnUrl"
        } else {
            $content = $content.TrimEnd() + "`nVNPAY_RETURN_URL=$returnUrl`n"
        }
        [System.IO.File]::WriteAllText($fullPath, $content, $utf8NoBom)
        Write-Host "  -> Da cap nhat tu dong: $file" -ForegroundColor Green
    }
}

if ($isCheckMode) {
    Write-Host ""
    Write-Host "[CHECK MODE] Kiem tra va cap nhat .env thanh cong ($runMode)!" -ForegroundColor Green
    exit 0
}

# 4. Mo giao dien theo doi goi tin Ngrok Web Inspector (chi mo khi co Ngrok)
Write-Host ""
if ($ngrokUrl) {
    Write-Host "[4/5] Mo giao dien theo doi Webhook (http://127.0.0.1:4040)..." -ForegroundColor Yellow
    Start-Process "http://127.0.0.1:4040"
} else {
    Write-Host "[4/5] Che do Localhost: Bo qua mo Ngrok Web Inspector (127.0.0.1:4040)." -ForegroundColor Yellow
}

# 5. Kiem tra JDK 21 & Khoi dong Commerce Service (Port 8083)
Write-Host ""
Write-Host "[5/5] Kiem tra va khoi dong Commerce Service (Port 8083)..." -ForegroundColor Yellow

$jdk21 = Get-ChildItem "C:\Program Files\Java\jdk-21*", "C:\Program Files\Eclipse Adoptium\jdk-21*" -ErrorAction SilentlyContinue | Select-Object -First 1
$javaCmdPrefix = ""
if ($jdk21) {
    Write-Host "  -> Tu dong nhan dien JDK 21: $($jdk21.FullName)" -ForegroundColor Green
    $javaCmdPrefix = "set `"JAVA_HOME=$($jdk21.FullName)`" && set `"PATH=$($jdk21.FullName)\bin;%PATH%`" && "
}

$conn8083 = Get-NetTCPConnection -LocalPort 8083 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn8083) {
    Write-Host "  -> Commerce Service dang chay san tren cong 8083 (PID: $($conn8083.OwningProcess))." -ForegroundColor Green
    $ans = Read-Host "  -> Ban co muon khoi dong lai Commerce Service de nhan cau hinh VNPAY_RETURN_URL moi khong? (y/N)"
    if ($ans -match "^[Yy]") {
        Write-Host "  -> Dang tat tien trinh cu (PID $($conn8083.OwningProcess))..." -ForegroundColor Cyan
        Stop-Process -Id $conn8083.OwningProcess -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
        Write-Host "  -> Dang mo cua so Commerce Service (Port 8083)..." -ForegroundColor Cyan
        $serviceDir = Join-Path $projectRoot "services\commerce-service"
        Start-Process -FilePath "cmd.exe" -ArgumentList "/k title Nexus Commerce Service (Port 8083) && cd /d `"$serviceDir`" && ${javaCmdPrefix}mvn spring-boot:run" -WindowStyle Normal
    } else {
        Write-Host "  -> Giu nguyen Commerce Service hien tai." -ForegroundColor Gray
    }
} else {
    Write-Host "  -> Commerce Service chua chay. Dang tu dong bat cua so Commerce Service (Port 8083)..." -ForegroundColor Cyan
    $serviceDir = Join-Path $projectRoot "services\commerce-service"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/k title Nexus Commerce Service (Port 8083) && cd /d `"$serviceDir`" && ${javaCmdPrefix}mvn spring-boot:run" -WindowStyle Normal
}

Write-Host ""
Write-Host "============================================================================" -ForegroundColor Green
Write-Host "   HOAN TAT! HE THONG SAN SANG TEST & DEMO THANH TOAN VNPAY SANDBOX         " -ForegroundColor Green
Write-Host "============================================================================" -ForegroundColor Green
