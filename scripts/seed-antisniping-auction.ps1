<#
.SYNOPSIS
    SCRUM-212: Quick 1-command reset ONLY for Auction #4 (Anti-Sniping, ~2-3 mins remaining).
.USAGE
    .\scripts\seed-antisniping-auction.ps1
    .\scripts\seed-antisniping-auction.ps1 -SecondsRemaining 150
#>
param(
    [int]$SecondsRemaining = 150
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $Root ".env"
$envMap = @{}
Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^([^#=]+)=(.*)$') {
        $envMap[$matches[1].Trim()] = $matches[2].Trim()
    }
}

$sql = @"
DO `$`$
DECLARE
    v_auc4 UUID := 'a2120000-0000-4000-8000-000000000004';
    v_buyer_two_id UUID;
BEGIN
    SELECT id INTO v_buyer_two_id FROM user_svc.users WHERE email = 'buyer.two@nexus.com' LIMIT 1;

    DELETE FROM auction_svc.bids WHERE auction_id = v_auc4;

    UPDATE auction_svc.auctions
    SET status = 'ACTIVE',
        current_price = 36000000.00,
        highest_bidder_id = v_buyer_two_id,
        bid_count = 1,
        start_time = now() - interval '30 minutes',
        end_time = now() + make_interval(secs => $SecondsRemaining),
        original_end_time = now() + make_interval(secs => $SecondsRemaining),
        extension_count = 0,
        winner_id = NULL,
        final_price = NULL,
        settled_at = NULL,
        payment_deadline_at = NULL,
        payment_status = NULL,
        ended_by_buy_now = false,
        fail_reason = NULL,
        updated_at = now()
    WHERE id = v_auc4;

    INSERT INTO auction_svc.bids (id, auction_id, bidder_id, bid_amount, bid_time, status, idempotency_key, masked_bidder_name)
    VALUES ('d2120004-0000-4000-8000-000000000001', v_auc4, v_buyer_two_id, 36000000.00, now() - interval '2 minutes', 'ACCEPTED', 'demo-212-a4-b1', 'tran***nam');

    UPDATE auction_svc.auction_deposits
    SET status = 'HELD', updated_at = now()
    WHERE auction_id = v_auc4;
END `$`$;
"@

Write-Host "[SCRUM-212] Resetting Auction #4 (Anti-Sniping) to $SecondsRemaining seconds remaining..." -ForegroundColor Cyan
$sql | docker exec -i -e "PGPASSWORD=$($envMap['DB_PASSWORD'])" nexus-postgres psql -h $envMap['DB_HOST'] -p $envMap['DB_PORT'] -U $envMap['DB_USER'] -d $envMap['DB_NAME'] -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL anti-sniping reset failed with exit code $LASTEXITCODE"
}
docker exec nexus-redis redis-cli FLUSHDB | Out-Null
Write-Host "[SCRUM-212] Ready! Open: http://localhost:5173/auctions/a2120000-0000-4000-8000-000000000004" -ForegroundColor Green
