# ===================================================================
# Nexus E-Commerce Auction - Local Workflow Testing CLI (PowerShell)
# ===================================================================
[CmdletBinding()]
param(
    [Parameter(Position = 0, Mandatory = $false)]
    [ValidateSet("list", "up", "test", "logs", "ps", "down", "help")]
    [string]$Command = "help",

    [Parameter(Position = 1, Mandatory = $false)]
    [string]$Workflow = ""
)

$ErrorActionPreference = "Continue"
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}
$ComposeFile = "compose.yaml"

function Show-Usage {
    Write-Host "===================================================================" -ForegroundColor Cyan
    Write-Host " Nexus E-Commerce Auction - Local Workflow Testing CLI (PowerShell)" -ForegroundColor Cyan
    Write-Host "===================================================================" -ForegroundColor Cyan
    Write-Host "Usage:"
    Write-Host "  .\script.ps1 list"
    Write-Host "  .\script.ps1 up <workflow>"
    Write-Host "  .\script.ps1 test <workflow>"
    Write-Host "  .\script.ps1 logs <workflow>"
    Write-Host "  .\script.ps1 ps <workflow>"
    Write-Host "  .\script.ps1 down <workflow>"
    Write-Host ""
    Write-Host "Available Workflows:"
    Write-Host "  catalog           (Catalog Service + Postgres schema catalog_svc)"
    Write-Host "  user-auth         (User Service + Postgres schema user_svc + Redis)"
    Write-Host "  auction-bidding   (User Service + Auction Service + Postgres + Redis)"
    Write-Host "  notification      (Notification Service + User Service + Postgres + Redis)"
    Write-Host "  full-system       (All 6 services + Postgres + Redis)"
    Write-Host "===================================================================" -ForegroundColor Cyan
}

function Get-ServicesForWorkflow([string]$wf) {
    switch ($wf) {
        "catalog" {
            return @("nexus-postgres", "catalog-service")
        }
        "user-auth" {
            return @("nexus-postgres", "nexus-redis", "user-service")
        }
        "auction-bidding" {
            return @("nexus-postgres", "nexus-redis", "user-service", "auction-service")
        }
        "notification" {
            return @("nexus-postgres", "nexus-redis", "user-service", "notification-service")
        }
        "full-system" {
            return @("nexus-postgres", "nexus-redis", "user-service", "catalog-service", "auction-service", "commerce-service", "fulfillment-service", "notification-service")
        }
        default {
            throw "Error: Unknown workflow '$wf'. Run '.\script.ps1 list' to see available workflows."
        }
    }
}

function Get-RunnerForWorkflow([string]$wf) {
    switch ($wf) {
        "catalog" { return "e2e-catalog" }
        "user-auth" { return "e2e-user-auth" }
        "auction-bidding" { return "e2e-auction-bidding" }
        "notification" { return "e2e-notification" }
        "full-system" { return "e2e-full-system" }
        default { throw "Error: Unknown runner for workflow '$wf'." }
    }
}

function Cleanup-Workflow([string]$wf) {
    $services = Get-ServicesForWorkflow $wf
    Write-Host "--> Stopping and cleaning up containers for workflow: $wf" -ForegroundColor Yellow
    docker compose -f $ComposeFile rm -sf @services 2>$null
}

if ($Command -eq "list") {
    @("catalog", "user-auth", "auction-bidding", "notification", "full-system") | ForEach-Object { Write-Host $_ }
    exit 0
}

if ($Command -eq "help" -or [string]::IsNullOrWhiteSpace($Workflow)) {
    Show-Usage
    exit 0
}

$targetServices = Get-ServicesForWorkflow $Workflow

switch ($Command) {
    "up" {
        Write-Host "--> Starting workflow [$Workflow] (services: $($targetServices -join ' '))..." -ForegroundColor Green
        docker compose -f $ComposeFile up -d --build @targetServices
        docker compose -f $ComposeFile ps @targetServices
    }
    "test" {
        try {
            Write-Host "--> [1/2] Building and waiting for healthy services: [$($targetServices -join ' ')]..." -ForegroundColor Cyan
            docker compose -f $ComposeFile up -d --build --wait @targetServices

            $runner = Get-RunnerForWorkflow $Workflow
            Write-Host "--> [2/2] Running E2E test runner: [$runner]..." -ForegroundColor Cyan
            docker compose -f $ComposeFile run --rm --no-deps $runner

            Write-Host ">>> PASS: Workflow [$Workflow] test succeeded! <<<" -ForegroundColor Green
        }
        catch {
            Write-Host "!!! Workflow [$Workflow] failed. Showing container logs before cleanup:" -ForegroundColor Red
            docker compose -f $ComposeFile logs --tail 80 @targetServices
            throw $_
        }
        finally {
            Cleanup-Workflow $Workflow
        }
    }
    "logs" {
        docker compose -f $ComposeFile logs -f @targetServices
    }
    "ps" {
        docker compose -f $ComposeFile ps @targetServices
    }
    "down" {
        Cleanup-Workflow $Workflow
        Write-Host "--> Workflow [$Workflow] has been stopped." -ForegroundColor Green
    }
}
