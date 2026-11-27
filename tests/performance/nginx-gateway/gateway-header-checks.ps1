param(
    [string]$BaseUrl = "http://127.0.0.1:8080",
    [string]$ImagePath = "/nexus-product-images/sample-product.jpg",
    [string]$ProductsPath = "/api/v1/products?page=1&limit=10"
)

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")

function Invoke-HeaderCheck {
    param(
        [string]$Label,
        [string]$Url,
        [string]$Method = "GET",
        [hashtable]$Headers = @{}
    )
    $curlArgs = @("-sS", "-D", "-", "-o", "NUL", "-X", $Method)
    foreach ($k in $Headers.Keys) {
        $curlArgs += @("-H", "$($k): $($Headers[$k])")
    }
    $curlArgs += $Url
    Write-Output "=== $Label ($Method $Url) ==="
    & curl.exe @curlArgs
    Write-Output ""
}

Invoke-HeaderCheck -Label "Health Check" -Url "$BaseUrl/healthz"
Invoke-HeaderCheck -Label "Gzip JSON Negotiation" -Url "$BaseUrl$ProductsPath" -Headers @{ "Accept-Encoding" = "gzip"; "Origin" = "https://nexuscommerce.online" }
Invoke-HeaderCheck -Label "Public Product Image Cache" -Url "$BaseUrl$ImagePath" -Headers @{ "Origin" = "https://nexuscommerce.online" }
Invoke-HeaderCheck -Label "Internal API Block (no slash)" -Url "$BaseUrl/api/v1/internal" -Headers @{ "X-Internal-Token" = "fake-token" }
Invoke-HeaderCheck -Label "Internal API Block (escrow)" -Url "$BaseUrl/api/v1/internal/wallets/escrow" -Method "POST" -Headers @{ "X-Internal-Token" = "fake-token" }
Invoke-HeaderCheck -Label "CORS Preflight OPTIONS" -Url "$BaseUrl/api/v1/auth/login" -Method "OPTIONS" -Headers @{ "Origin" = "https://nexuscommerce.online"; "Access-Control-Request-Method" = "POST" }
