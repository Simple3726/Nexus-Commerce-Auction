# NEXUS Nginx Gateway Performance & Verification Suite (BE-4)

Reproducible load-testing, header-validation, and read-only K3s monitoring scripts for `[OPT-INFRA] Optimize Nginx Gateway (Rate Limit, Gzip, Static Cache) & Light Stress Testing on K3s`.

## Scripts

| File | Purpose | Default Target |
|---|---|---|
| `gateway-user-journey.js` | k6 normal read-only user journey (Homepage APIs, public image, Auction listing/room/bid-history, WebSocket STOMP `/ws/auctions`) | `http://127.0.0.1:8080` |
| `gateway-rate-limit-local.js` | k6 isolated rate-limit burst verification (`/api/v1/auth/login` + `POST /api/v1/auctions/{id}/bids` vs unaffected `GET` bid history) | `http://127.0.0.1:8080` |
| `gateway-header-checks.ps1` | Curl header checks for Gzip, `Cache-Control: public, max-age=86400`, internal API `403`, and CORS preflight | `http://127.0.0.1:8080` |
| `collect-k3s-metrics.ps1` | Read-only K3s Pod/Container CPU, RAM, Ready, Restarts, and OOMKilled CSV sampler (15–30s interval) | Current `kubectl` context (`nexus`) |

## Safety Guards & Operator Preflight Checklist

Before running against any shared or production K3s environment (`https://nexuscommerce.online`), the authorized operator **MUST** confirm:
1. Approved test window and responsible operator on standby to abort (`Ctrl+C`).
2. `kubectl config current-context` points to the authorized cluster and `collect-k3s-metrics.ps1` is actively recording.
3. Supabase / HikariCP connection monitoring is open and visible.
4. Target concurrency stays within **25–30 VUs** for **180s steady-state** (no financial mutations, no real bids, no real orders, no VNPay callbacks).
5. `gateway-rate-limit-local.js` is **NOT** run against production without separate written authorization.

### Immediate Stop Conditions
Abort (`Ctrl+C`) immediately if:
- Any sustained HTTP 5xx error appears (`nexus_http_5xx_rate > 0`).
- Any Pod becomes NotReady, restarts increase, or `OOMKilled` occurs.
- Supabase / HikariCP connection pool approaches saturation or emits acquisition timeouts.
- Unexpected HTTP 429 occurs during normal read-only browsing.
- Monitoring becomes unavailable.

## Usage Examples

### 1. Local Header Checks
```powershell
.\tests\performance\nginx-gateway\gateway-header-checks.ps1 -BaseUrl http://127.0.0.1:8080
```

### 2. Local k6 Smoke Test (via Docker `grafana/k6`)
```powershell
docker run --rm -i --add-host host.docker.internal:host-gateway `
  -e BASE_URL=http://host.docker.internal:8080 -e VUS=5 -e STEADY_DURATION=15s -e RAMP_UP=5s `
  grafana/k6 run - < .\tests\performance\nginx-gateway\gateway-user-journey.js
```

### 3. Authorized K3s 30-VU / 180s Acceptance Run
```powershell
# Terminal 1 — Start read-only K3s metrics sampling (15s interval, 16 samples = 4 min)
.\tests\performance\nginx-gateway\collect-k3s-metrics.ps1 -Namespace nexus -Phase optimized -IntervalSeconds 15 -Samples 16

# Terminal 2 — Run k6 with explicit remote opt-in
k6 run -e BASE_URL=https://nexuscommerce.online -e ALLOW_REMOTE_TARGET=true `
  -e AUCTION_ID=<approved-read-only-auction-uuid> -e VUS=30 -e STEADY_DURATION=180s `
  --summary-export K6_Optimized_Summary.json `
  .\tests\performance\nginx-gateway\gateway-user-journey.js
```
