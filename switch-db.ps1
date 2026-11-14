<#
.SYNOPSIS
    Switch database profile giua LOCAL (Docker Postgres) va SUPABASE.
.USAGE
    .\switch-db.ps1 local     # Chuyen sang dung Local Docker Postgres
    .\switch-db.ps1 supabase  # Chuyen sang dung Supabase Remote DB
    .\switch-db.ps1           # Kiem tra profile dang duoc kich hoat
#>
param(
    [ValidateSet("local", "supabase", "")]
    [string]$Profile = ""
)

$Root = $PSScriptRoot

function Get-CurrentProfile {
    if (-not (Test-Path "$Root\.env")) { return "chua_co_file_.env" }
    $content = Get-Content "$Root\.env" -Raw
    if ($content -match "PROFILE:\s*LOCAL") { return "local" }
    if ($content -match "PROFILE:\s*SUPABASE") { return "supabase" }
    if ($content -match "supabase\.com") { return "supabase" }
    if ($content -match "localhost:5432") { return "local" }
    return "unknown"
}

$current = Get-CurrentProfile

if ($Profile -eq "") {
    Write-Host "=========================================" -ForegroundColor Cyan
    Write-Host "  Current DB Profile: " -NoNewline -ForegroundColor Cyan
    if ($current -eq "local") {
        Write-Host "LOCAL (Postgres Docker @ localhost:5432)" -ForegroundColor Green
    } elseif ($current -eq "supabase") {
        Write-Host "SUPABASE (Remote Pooler @ aws-0-ap-northeast-1)" -ForegroundColor Magenta
    } else {
        Write-Host "$current" -ForegroundColor Yellow
    }
    Write-Host "=========================================" -ForegroundColor Cyan
    Write-Host "Usage: .\switch-db.ps1 [local|supabase]" -ForegroundColor Gray
    exit 0
}

$Profile = $Profile.ToLower()

if ($Profile -eq $current) {
    Write-Host "[INFO] Project dang su dung san profile '$Profile'." -ForegroundColor Yellow
} else {
    $source = if ($Profile -eq "local") { ".env.local" } else { ".env.supabase" }

    if (-not (Test-Path "$Root\$source")) {
        Write-Error "File profile '$source' khong ton tai!"
        exit 1
    }

    Copy-Item "$Root\$source" "$Root\.env" -Force
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host "  [OK] Da chuyen sang profile: $Profile" -ForegroundColor Green
    Write-Host "  -> File .env da duoc cap nhat tu $source" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
}

if ($Profile -eq "local") {
    $dockerRunning = $false
    try {
        $container = docker ps --filter "name=nexus-postgres" --format "{{.Status}}" 2>$null
        if ($container -match "Up") {
            $dockerRunning = $true
        }
    } catch {
        # docker CLI might not be found or daemon not running
    }

    if ($dockerRunning) {
        Write-Host "  Container 'nexus-postgres' dang hoat dong san sang." -ForegroundColor Green
    } else {
        Write-Host "  [CHU Y] Container 'nexus-postgres' chua chay!" -ForegroundColor Yellow
        Write-Host "  Chay lenh sau de khoi dong:" -ForegroundColor Yellow
        Write-Host "    docker compose -f infra/docker-compose.local.yml up -d" -ForegroundColor White
    }
}
