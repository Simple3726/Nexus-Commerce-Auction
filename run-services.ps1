<#
.SYNOPSIS
    Nexus E-Commerce Auction - Start and manage all 6 microservices concurrently.
.DESCRIPTION
    Launches user-service, catalog-service, commerce-service, auction-service,
    notification-service, and fulfillment-service concurrently.
.USAGE
    .\run-services.ps1                # Start all 6 services (Windows Terminal tabs if available, or 6 windows)
    .\run-services.ps1 -Mode windows  # Force separate PowerShell windows
    .\run-services.ps1 -Mode tabs     # Force Windows Terminal tabs
    .\run-services.ps1 status         # Check running status and health on ports 8081-8086
    .\run-services.ps1 stop           # Stop all running services on ports 8081-8086
    .\run-services.ps1 -Services "catalog,user" # Start only specific services
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet("start", "status", "stop", "build", "help")]
    [string]$Action = "start",

    [Parameter(Position = 1)]
    [string]$Services = "all",

    [ValidateSet("auto", "tabs", "windows", "hidden")]
    [string]$Mode = "auto",

    [Alias("fe")]
    [switch]$WithFrontend
)

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# Configure Java 21 and memory optimization if needed
$jdkCandidates = @(
    "C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot",
    "C:\Program Files\Java\jdk-21.0.12",
    "C:\Program Files\Java\latest",
    "C:\Users\nguye\.antigravity-ide\extensions\redhat.java-1.56.0-win32-x64\jre\21.0.12.1-win32-x86_64",
    "C:\Users\yen09\.antigravity-ide\extensions\redhat.java-1.56.0-win32-x64\jre\21.0.12.1-win32-x86_64"
)
foreach ($cand in $jdkCandidates) {
    if (Test-Path $cand) {
        $env:JAVA_HOME = $cand
        $env:Path = "$cand\bin;$env:Path"
        break
    }
}
$activeJdk21 = if ($env:JAVA_HOME -and (Test-Path $env:JAVA_HOME)) { $env:JAVA_HOME.TrimEnd('\') } else { "" }
if (-not $env:MAVEN_OPTS) {
    $env:MAVEN_OPTS = "-Xms128m -Xmx384m"
}
$ServiceDefs = @(
    @{ Name = "user-service";         Port = 8081; Dir = "user-service";         Color = "Cyan";    Short = "user" }
    @{ Name = "catalog-service";      Port = 8082; Dir = "catalog-service";      Color = "Green";   Short = "catalog" }
    @{ Name = "commerce-service";     Port = 8083; Dir = "commerce-service";     Color = "Yellow";  Short = "commerce" }
    @{ Name = "auction-service";      Port = 8084; Dir = "auction-service";      Color = "Magenta"; Short = "auction" }
    @{ Name = "notification-service"; Port = 8085; Dir = "notification-service"; Color = "Blue";    Short = "notification" }
    @{ Name = "fulfillment-service";  Port = 8086; Dir = "fulfillment-service";  Color = "DarkCyan";Short = "fulfillment" }
)

function Show-Status {
    Write-Host "`n==========================================================================" -ForegroundColor Cyan
    Write-Host "                NEXUS MICROSERVICES RUNTIME STATUS                       " -ForegroundColor Cyan
    Write-Host "==========================================================================" -ForegroundColor Cyan
    Write-Host ("{0,-22} {1,-8} {2,-10} {3,-12} {4}" -f "SERVICE", "PORT", "PID", "STATUS", "HEALTH / LOCAL URL") -ForegroundColor Gray
    Write-Host "--------------------------------------------------------------------------" -ForegroundColor DarkGray

    foreach ($svc in $ServiceDefs) {
        $conn = Get-NetTCPConnection -LocalPort $svc.Port -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 } | Select-Object -First 1
        if ($conn) {
            $pidVal = $conn.OwningProcess
            $statusStr = "RUNNING"
            Write-Host ("{0,-22} {1,-8} {2,-10} " -f $svc.Name, $svc.Port, $pidVal) -NoNewline
            Write-Host ("{0,-12}" -f $statusStr) -ForegroundColor Green -NoNewline
            Write-Host (" http://localhost:{0}/actuator/health" -f $svc.Port) -ForegroundColor DarkGray
        } else {
            Write-Host ("{0,-22} {1,-8} {2,-10} " -f $svc.Name, $svc.Port, "-") -NoNewline
            Write-Host ("{0,-12}" -f "STOPPED") -ForegroundColor Red -NoNewline
            Write-Host (" http://localhost:{0}" -f $svc.Port) -ForegroundColor DarkGray
        }
    }

    # Frontend status
    $feConn = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 } | Select-Object -First 1
    if ($feConn) {
        Write-Host ("{0,-22} {1,-8} {2,-10} " -f "frontend (vite)", 5173, $feConn.OwningProcess) -NoNewline
        Write-Host ("{0,-12}" -f "RUNNING") -ForegroundColor Green -NoNewline
        Write-Host " http://localhost:5173" -ForegroundColor DarkGray
    } else {
        Write-Host ("{0,-22} {1,-8} {2,-10} " -f "frontend (vite)", 5173, "-") -NoNewline
        Write-Host ("{0,-12}" -f "STOPPED") -ForegroundColor Red -NoNewline
        Write-Host " http://localhost:5173" -ForegroundColor DarkGray
    }
    Write-Host "==========================================================================`n" -ForegroundColor Cyan
}

function Stop-AllServices {
    Write-Host "`n--> Stopping all active Nexus microservices and frontend..." -ForegroundColor Yellow
    $stoppedCount = 0
    $allPorts = ($ServiceDefs | ForEach-Object { $_.Port }) + @(5173)
    foreach ($port in $allPorts) {
        $conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 }
        foreach ($conn in $conns) {
            $processId = $conn.OwningProcess
            if ($processId -and $processId -gt 0) {
                try {
                    $proc = Get-Process -Id $processId -ErrorAction SilentlyContinue
                    if ($proc) {
                        Write-Host "  Stopping PID $processId (Port $port)..." -ForegroundColor Gray
                        Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
                        $stoppedCount++
                    }
                } catch {
                    Write-Warning "Could not stop PID $processId"
                }
            }
        }
    }
    if ($stoppedCount -eq 0) {
        Write-Host "[OK] No active service processes found on ports 8081-8086.`n" -ForegroundColor Green
    } else {
        Write-Host "[OK] Successfully stopped $stoppedCount service process(es).`n" -ForegroundColor Green
    }
}

function Build-AllServices {
    Write-Host "`n--> Building shared nexus-common and all services (skipTests)..." -ForegroundColor Cyan
    Push-Location "$Root\services"
    try {
        if (Test-Path ".\mvnw.cmd") {
            .\mvnw.cmd clean install -DskipTests
        } else {
            mvn clean install -DskipTests
        }
    } finally {
        Pop-Location
    }
}

function Start-Services {
    $selected = @()
    if ($Services -eq "all") {
        $selected = $ServiceDefs
    } else {
        $names = $Services.Split(",") | ForEach-Object { $_.Trim().ToLower() }
        $selected = $ServiceDefs | Where-Object { 
            $names -contains $_.Short -or $names -contains $_.Name 
        }
    }

    if ($selected.Count -eq 0) {
        Write-Warning "No matching services found for '$Services'. Available: user, catalog, commerce, auction, notification, fulfillment, all"
        return
    }

    Write-Host "`n==========================================================================" -ForegroundColor Cyan
    Write-Host "             STARTING $($selected.Count) NEXUS MICROSERVICE(S)           " -ForegroundColor Cyan
    Write-Host "==========================================================================" -ForegroundColor Cyan

    $hasWt = (Get-Command wt -ErrorAction SilentlyContinue) -ne $null
    $useTabs = ($Mode -eq "tabs") -or ($Mode -eq "auto" -and $hasWt)

    if ($Mode -eq "hidden") {
        Write-Host "--> Launching microservices silently in the background (hidden)..." -ForegroundColor Green

        foreach ($svc in $selected) {
            $svcPath = "$Root\services\$($svc.Dir)"
            $scriptBody = @"
if ('$activeJdk21') {
    `$env:JAVA_HOME = '$activeJdk21'
    `$env:Path = '$activeJdk21\bin;' + `$env:Path
}
`$env:MAVEN_OPTS = '-Xms128m -Xmx384m'
cd "$svcPath"
if (Test-Path '..\mvnw.cmd') {
    ..\mvnw.cmd spring-boot:run
} else {
    mvn spring-boot:run
}
"@
            $bytes = [System.Text.Encoding]::Unicode.GetBytes($scriptBody)
            $encodedCmd = [System.Convert]::ToBase64String($bytes)

            Write-Host "  Launching $($svc.Name) silently (Port: $($svc.Port))..." -ForegroundColor Gray
            Start-Process powershell -WindowStyle Hidden -ArgumentList "-ExecutionPolicy", "Bypass", "-EncodedCommand", $encodedCmd
            Start-Sleep -Milliseconds 600
        }

        if ($WithFrontend) {
            $fePath = "$Root\frontend"
            $feScriptBody = @"
cd "$fePath"
npm run dev
"@
            $feBytes = [System.Text.Encoding]::Unicode.GetBytes($feScriptBody)
            $feEncoded = [System.Convert]::ToBase64String($feBytes)
            Write-Host "  Launching frontend silently (Port: 5173)..." -ForegroundColor Gray
            Start-Process powershell -WindowStyle Hidden -ArgumentList "-ExecutionPolicy", "Bypass", "-EncodedCommand", $feEncoded
        }
    } elseif ($useTabs -and $hasWt) {
        Write-Host "--> Launching via Windows Terminal (wt.exe) with tabs..." -ForegroundColor Green

        foreach ($svc in $selected) {
            $svcPath = "$Root\services\$($svc.Dir)"
            $scriptBody = @"
if ('$activeJdk21') {
    `$env:JAVA_HOME = '$activeJdk21'
    `$env:Path = '$activeJdk21\bin;' + `$env:Path
}
`$env:MAVEN_OPTS = '-Xms128m -Xmx384m'
cd "$svcPath"
`$host.UI.RawUI.WindowTitle = '$($svc.Name) [:$($svc.Port)]'
Write-Host '===================================================' -ForegroundColor $($svc.Color)
Write-Host ' Starting $($svc.Name) on port $($svc.Port)...' -ForegroundColor $($svc.Color)
Write-Host '===================================================' -ForegroundColor $($svc.Color)
if (Test-Path '..\mvnw.cmd') {
    ..\mvnw.cmd spring-boot:run
} else {
    mvn spring-boot:run
}
"@
            $bytes = [System.Text.Encoding]::Unicode.GetBytes($scriptBody)
            $encodedCmd = [System.Convert]::ToBase64String($bytes)

            Write-Host "  Opening tab for $($svc.Name) (Port: $($svc.Port))..." -ForegroundColor Gray
            Start-Process "wt.exe" -ArgumentList @("-w", "0", "new-tab", "--title", "$($svc.Name)", "powershell", "-NoExit", "-EncodedCommand", $encodedCmd)
            Start-Sleep -Milliseconds 600
        }

        if ($WithFrontend) {
            $fePath = "$Root\frontend"
            $feScriptBody = @"
cd "$fePath"
`$host.UI.RawUI.WindowTitle = 'frontend [:5173]'
Write-Host '===================================================' -ForegroundColor Green
Write-Host ' Starting Nexus Frontend on port 5173...' -ForegroundColor Green
Write-Host '===================================================' -ForegroundColor Green
npm run dev
"@
            $feBytes = [System.Text.Encoding]::Unicode.GetBytes($feScriptBody)
            $feEncoded = [System.Convert]::ToBase64String($feBytes)
            Write-Host "  Opening tab for frontend (Port: 5173)..." -ForegroundColor Gray
            Start-Process "wt.exe" -ArgumentList @("-w", "0", "new-tab", "--title", "frontend", "powershell", "-NoExit", "-EncodedCommand", $feEncoded)
        }
    } else {
        Write-Host "--> Launching via separate PowerShell windows..." -ForegroundColor Green

        foreach ($svc in $selected) {
            $svcPath = "$Root\services\$($svc.Dir)"
            $scriptBody = @"
if ('$activeJdk21') {
    `$env:JAVA_HOME = '$activeJdk21'
    `$env:Path = '$activeJdk21\bin;' + `$env:Path
}
`$env:MAVEN_OPTS = '-Xms128m -Xmx384m'
cd "$svcPath"
`$host.UI.RawUI.WindowTitle = '$($svc.Name) [:$($svc.Port)]'
Write-Host '===================================================' -ForegroundColor $($svc.Color)
Write-Host ' Starting $($svc.Name) on port $($svc.Port)...' -ForegroundColor $($svc.Color)
Write-Host '===================================================' -ForegroundColor $($svc.Color)
if (Test-Path '..\mvnw.cmd') {
    ..\mvnw.cmd spring-boot:run
} else {
    mvn spring-boot:run
}
"@
            $bytes = [System.Text.Encoding]::Unicode.GetBytes($scriptBody)
            $encodedCmd = [System.Convert]::ToBase64String($bytes)
            
            Write-Host "  Launching $($svc.Name) (Port: $($svc.Port))..." -ForegroundColor Gray
            Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-EncodedCommand", $encodedCmd
            Start-Sleep -Milliseconds 600
        }

        if ($WithFrontend) {
            $fePath = "$Root\frontend"
            $feScriptBody = @"
cd "$fePath"
`$host.UI.RawUI.WindowTitle = 'Frontend [:5173]'
Write-Host '===================================================' -ForegroundColor Green
Write-Host ' Starting Nexus Frontend on port 5173...' -ForegroundColor Green
Write-Host '===================================================' -ForegroundColor Green
npm run dev
"@
            $feBytes = [System.Text.Encoding]::Unicode.GetBytes($feScriptBody)
            $feEncoded = [System.Convert]::ToBase64String($feBytes)
            Write-Host "  Launching frontend (Port: 5173)..." -ForegroundColor Gray
            Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-EncodedCommand", $feEncoded
        }
    }

    Write-Host "`n[OK] Launch commands dispatched. Services are starting up." -ForegroundColor Green
    Write-Host "Run '.\run-services.ps1 status' in a few seconds to monitor ports." -ForegroundColor Cyan
    Write-Host "Run '.\run-services.ps1 stop' when you want to terminate them all.`n" -ForegroundColor DarkGray
}

switch ($Action) {
    "status" { Show-Status }
    "stop"   { Stop-AllServices }
    "build"  { Build-AllServices }
    "help"   {
        Write-Host "Usage:"
        Write-Host "  .\run-services.ps1               # Start all 6 services"
        Write-Host "  .\run-services.ps1 -Mode hidden  # Start all services silently in background (no windows)"
        Write-Host "  .\run-services.ps1 -Mode windows # Start in 6 separate windows"
        Write-Host "  .\run-services.ps1 status        # View health and port status (8081-8086)"
        Write-Host "  .\run-services.ps1 stop          # Stop all active services"
        Write-Host "  .\run-services.ps1 build         # Rebuild all service modules"
        Write-Host "  .\run-services.ps1 start user,catalog # Start only user and catalog"
    }
    default  { Start-Services }
}

