# NEXUS AUCTION SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-04-AUCTION` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `USE CASE SPECIFICATION - Auction Service (06 Oct 2026)` |
| **Service Scope** | `services/auction-service` (Port `8084`, Schema `auction_svc`, 6 REST Controllers, 7 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision & Traceability Summary (06 Oct 2026 → v2.0 Nov 2026 As-Built)

Several core rules from the October 2026 draft diverged significantly in the production implementation (notably Anti-Sniping timing/count, mandatory 10% Buyer Wallet deposit, cross-shop `ROLE_SELLER` bidding, Reserve Price, Buy Now, Redis 3s read-cache, and WebSocket live rooms). All 8 original UCs are revised and **6 new Use Cases (`UC-AUC-09` – `UC-AUC-14`)** are added.

| Old UC ID (Oct 2026) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-AUC-01` (Create Auction) | **Revised** | `UC-AUC-01` | Added `PUT /api/v1/seller/auctions/{id}` (edit while `DRAFT`/`SCHEDULED`), SKU ownership check & immutable product snapshot from `catalog-service`, optional `reservePrice`, `buyNowPrice`, inspection certificate, and automatic `10%` deposit calculation (`MANDATORY_DEPOSIT_RATE = 0.10`). |
| `UC-AUC-02` (Activate Auction) | **Revised** | `UC-AUC-02` | Transitions `SCHEDULED → ACTIVE`, invalidates Redis cache, broadcasts WebSocket `/ws/auctions`, and emits `auction.started.v1`. |
| `UC-AUC-03` (Place Bid) | **Revised** | `UC-AUC-03` | Corrected **Anti-Sniping** to **30-second window**, **+5-minute extension**, **max 2 extensions** (old spec said 5-min window max 1); auto-holds 10% deposit on first bid; `ROLE_SELLER` CAN bid on other shops (only self-bidding blocked); CAS optimistic concurrency (`MAX_CAS_RETRIES = 2`); idempotency key; WebSocket push. |
| `UC-AUC-04` (End & Settlement) | **Revised** | `UC-AUC-04` | Exact 9 `AuctionStatus` states (`DRAFT`, `SCHEDULED`, `ACTIVE`, `ENDED`, `SETTLED`, `COMPLETED`, `UNPAID`, `FAILED`, `CANCELLED`); 2-second settlement scheduler (`settlement-ms = 2000`); Reserve Price check (`FAILED` if unmet); refunds losing deposits; 24-hour payment deadline (`UNPAID` + deposit forfeit to Seller + `BR-14` -10 reputation penalty). |
| `UC-AUC-05` (Configure Rules) | **Revised** | `UC-AUC-05` | Exact verified config: `min-duration-minutes = 60`, `max-duration-hours = 168`, `max-active-auctions-per-seller = 5`, `anti-sniping-enabled = true`, `room-ttl-seconds = 3`, `failure-backoff-ms = 3000`. |
| `UC-AUC-06` (Cancel Auction) | **Revised** | `UC-AUC-06` | Seller cancel (`POST /api/v1/seller/auctions/{id}/cancel`), Admin force-cancel (`POST /api/v1/admin/auctions/{id}/force-cancel` or `/cancel`), AND automatic cancel on `product.deleted.v1` / `product.status_changed.v1`; always refunds all `HELD` deposits. |
| `UC-AUC-07` (View Details & List) | **Revised** | `UC-AUC-07` | Backed by Redis Read-Cache (`3s` TTL with automatic DB fallback + `3000ms` failure backoff) + live STOMP WebSocket `/ws/auctions`; hides `reservePrice` from public Buyer response DTO (`BuyerAuctionDetailResponse`). |
| `UC-AUC-08` (View Bid History) | **Revised** | `UC-AUC-08` | `GET /api/v1/auctions/{id}/bids` with 5 `BidStatus` values (`ACCEPTED`, `WINNING`, `OUTBID`, `WON`, `REJECTED`). |
| — | **NEW** | `UC-AUC-09` | **Manage 10% Mandatory Auction Deposit & Smart Wallet Exposure** (`POST /auctions/{id}/deposits`, `GET /deposits/me`). |
| — | **NEW** | `UC-AUC-10` | **Execute Instant Buy Now Purchase on Active Auction** (`buyNowPrice`, `auction.bought_now.v1`). |
| — | **NEW** | `UC-AUC-11` | **Auction Pre-Bid Q&A Inquiries & Inspection Certificate** (`GET/POST /inquiries`, `PATCH /answer`, 1000/2000 chars). |
| — | **NEW** | `UC-AUC-12` | **View Personal Bid History & Auction Settlement Details** (`GET /api/v1/users/me/bids`, `GET /auctions/{id}/settlement`). |
| — | **NEW** | `UC-AUC-13` | **Seller Auction Dashboard & Admin Auction Statistics** (`GET /api/v1/seller/dashboard`, `GET /api/v1/admin/auctions/stats`). |
| — | **NEW** | `UC-AUC-14` | **Internal Auction Events, Deposit Verification & User Auction Stats** (`InternalAuctionEventController`). |

---

## 2. Revised Core Use Cases (`UC-AUC-01` – `UC-AUC-08`)

### UC-AUC-01 – Create & Update Seller Auction

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-01` – Create & Update Seller Auction |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `catalog-service` (SKU Ownership & Snapshot), `notification-service` |
| **Trigger** | Seller creates a new auction or edits an unstarted (`DRAFT`/`SCHEDULED`) auction in Seller Center. |
| **Description** | Verifies the Seller owns the target `ACTIVE` SKU, captures an immutable product snapshot (title, image, specs, optional inspection certificate), validates VND pricing (`startingPrice`, `bidIncrement`, optional `reservePrice`, optional `buyNowPrice`), calculates the mandatory 10% deposit, checks the max 5 active auctions cap, and persists the auction. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_SELLER` and owns the referenced `ACTIVE` SKU.<br>`PRE-2`: Seller currently has `< 5` active/scheduled auctions (`MAX_ACTIVE_AUCTIONS_PER_SELLER = 5`).<br>`PRE-3`: Auction duration is between `60 minutes` and `168 hours` (7 days). |
| **Post-conditions** | `POST-1`: Auction saved in `DRAFT` or `SCHEDULED` with immutable product snapshot and `depositAmount = startingPrice * 0.10`.<br>`POST-2`: `auction.created.v1` (or `auction.updated.v1`) emitted via Outbox. |
| **Normal Flow** | 1. Seller submits SKU ID, `startingPrice`, `bidIncrement`, optional `reservePrice`, optional `buyNowPrice`, `startTime`, `endTime`, `visibilityType` (`PUBLIC`/`RESTRICTED`), and optional inspection certificate metadata to `POST /api/v1/seller/auctions` `[see 1-AF]`.<br>2. `SellerAuctionService` calls `catalog-service` (`GET /api/v1/internal/catalog/skus/{identifier}/ownership`) to verify ownership and capture immutable snapshot.<br>3. System validates duration (`60m <= end - start <= 168h`), pricing hierarchy (`buyNowPrice > startingPrice`, `reservePrice >= startingPrice`), and active count `< 5`.<br>4. System sets `depositAmount = startingPrice * 0.10`, persists auction, writes `auction.created.v1` to `outbox_event`, and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Update Auction** — While auction is `DRAFT` or `SCHEDULED` (before activation), Seller modifies fields via `PUT /api/v1/seller/auctions/{id}`, emitting `auction.updated.v1`. |
| **Exceptions** | `1-EF`: **SKU Not Owned or Inactive** — Returns `403/400`.<br>`2-EF`: **Active Auction Limit (>= 5) or Invalid Duration** — Returns `400/409`.<br>`3-EF`: **Edit Attempt on `ACTIVE`/`ENDED` Auction** — Returns `409 Conflict`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Regular seller auction scheduling. |
| **Business Rules** | `BR-1`: `DEFAULT_MIN_DURATION_MINUTES = 60`, `DEFAULT_MAX_DURATION_HOURS = 168`, `DEFAULT_MAX_ACTIVE_AUCTIONS_PER_SELLER = 5`.<br>`BR-2`: `MANDATORY_DEPOSIT_RATE = 0.10` (10% of `startingPrice`).<br>`BR-3`: Immutable product snapshot ensures later catalog edits never distort a live auction. |
| **Other Information** | Endpoints: `POST /api/v1/seller/auctions`, `PUT /api/v1/seller/auctions/{id}`, `GET /api/v1/seller/auctions`. Events: `auction.created.v1`, `auction.updated.v1`. |
| **Assumptions** | `AS-1`: All prices are denominated in VND (`NUMERIC(19,2)`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[POST / PUT Seller Auction]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Verify SKU Ownership & Snapshot via catalog-service]
        A2{Active < 5 & 60m..168h & Prices Valid?}
        A3[Calc 10% Deposit + Save SCHEDULED + Emit auction.created.v1]
        A4[Return 400/403/409]
    end
    S1 --> A1 --> A2
    A2 -->|Yes| A3
    A2 -->|No| A4
```

---

### UC-AUC-02 – Scheduled Auction Activation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-02` – Scheduled Auction Activation |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | System Scheduler (`auction-service`) |
| **Secondary Actors** | Redis Cache, WebSocket (`/ws/auctions`), `notification-service` |
| **Trigger** | Scheduler detects `SCHEDULED` auctions where `startTime <= now`. |
| **Description** | Automatically transitions scheduled auctions to `ACTIVE`, evicts stale room caches, pushes a live WebSocket event to waiting viewers, and emits `auction.started.v1`. |
| **Preconditions** | `PRE-1`: Auction is in `AuctionStatus.SCHEDULED` and `startTime <= currentTimestamp`. |
| **Post-conditions** | `POST-1`: Auction transitions to `ACTIVE`, accepting bids (`UC-AUC-03`) and Buy Now (`UC-AUC-10`).<br>`POST-2`: WebSocket broadcast sent on `/ws/auctions` and `auction.started.v1` written to Outbox. |
| **Normal Flow** | 1. Scheduler polls `SCHEDULED` auctions with `startTime <= now`.<br>2. System atomically updates status to `ACTIVE`, invalidates Redis room cache, emits `auction.started.v1`, and broadcasts `AuctionRealtimeUpdate` over `/ws/auctions`. |
| **Alternative Flows** | `1-AF`: **Product Deactivated Before Start** — Already cancelled by `AuctionInboxEventService` (`UC-AUC-14`) so scheduler skips it cleanly. |
| **Exceptions** | `1-EF`: **Concurrent Scheduler Node** — Optimistic lock / conditional update guarantees exactly-once activation. |
| **Priority** | High |
| **Frequency of Use** | High — Runs continuously on schedule. |
| **Business Rules** | `BR-1`: Only `SCHEDULED` auctions with `startTime <= now` activate; `DRAFT` auctions never auto-activate. |
| **Other Information** | Event: `auction.started.v1`. WebSocket topic: `/ws/auctions`. |
| **Assumptions** | `AS-1`: Database and application clocks are NTP-synchronized. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Scheduler["auction-service Scheduler"]
        SC1[Poll SCHEDULED where startTime <= now] --> SC2[Update Status -> ACTIVE]
        SC2 --> SC3[Evict Redis Cache + Push /ws/auctions + Emit auction.started.v1]
    end
```

---

### UC-AUC-03 – Place Bid with Auto-Deposit Hold, CAS Concurrency & Anti-Sniping

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-03` – Place Bid with Auto-Deposit Hold, CAS Concurrency & Anti-Sniping |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer (or Cross-Shop `ROLE_SELLER`) |
| **Secondary Actors** | `user-service` (Wallet Escrow `HOLD_BUYER`), Redis Cache, WebSocket (`/ws/auctions`), `notification-service` |
| **Trigger** | Authenticated user submits a bid on an `ACTIVE` auction. |
| **Description** | Processes high-concurrency real-time bids using optimistic Compare-And-Swap (`MAX_CAS_RETRIES = 2`), idempotency keys, automatic 10% Buyer Wallet deposit holding on first participation, real-time Anti-Sniping (`<= 30s` remaining → `+5m`, max `2` extensions), instant Buy Now escalation if `amount >= buyNowPrice`, and live WebSocket broadcasting. |
| **Preconditions** | `PRE-1`: Auction is `ACTIVE` and `now < endTime`.<br>`PRE-2`: Bidder is authenticated (`ROLE_BUYER` or `ROLE_SELLER` where `bidderId != sellerId`).<br>`PRE-3`: Bid meets minimum threshold (`>= startingPrice` for first bid; `>= currentPrice + bidIncrement` thereafter). |
| **Post-conditions** | `POST-1`: New Bid recorded as `WINNING`; previous highest bid updated to `OUTBID`.<br>`POST-2`: Bidder's 10% deposit is `HELD` in `user-service` (if first bid).<br>`POST-3`: If placed within last 30s and `extensionCount < 2`, `endTime` extends by `+5 minutes` and `auction.extended.v1` is emitted.<br>`POST-4`: Redis room cache invalidated, `/ws/auctions` pushed, `auction.bid.placed.v1` & `auction.bid.outbid.v1` emitted. |
| **Normal Flow** | 1. Bidder submits `amount` and `idempotencyKey` to `POST /api/v1/auctions/{auctionId}/bids`.<br>2. `PlaceBidService` checks idempotency key and verifies `bidderId != auction.sellerId` (cross-shop `ROLE_SELLER` allowed).<br>3. If `buyNowPrice != null && amount >= buyNowPrice`, delegates to Instant Buy Now (`UC-AUC-10`) `[see 1-AF]`.<br>4. If bidder does not yet hold a `HELD` deposit on this auction, system automatically calls `user-service` (`HOLD_BUYER` for `depositAmount`) and persists `AuctionDepositStatus.HELD` (`UC-AUC-09`).<br>5. `PlaceBidTxExecutor` executes CAS update (retrying up to `MAX_CAS_RETRIES = 2`), updates previous leader bid to `OUTBID`, saves new bid as `WINNING`, and increments `bidCount`.<br>6. **Anti-Sniping Check:** If `anti-sniping-enabled == true` AND `endTime - now <= 30s` AND `extensionCount < 2`, system extends `endTime += 5 minutes`, increments `extensionCount`, and writes `auction.extended.v1`.<br>7. System writes `auction.bid.placed.v1` & `auction.bid.outbid.v1` to Outbox, evicts Redis cache, pushes `AuctionRealtimeUpdate` on `/ws/auctions`, and returns `200/201`. |
| **Alternative Flows** | `1-AF`: **Instant Buy Now Triggered** — Bid >= `buyNowPrice` settles auction immediately (`UC-AUC-10`).<br>`2-AF`: **Duplicate Idempotency Key** — Returns the original accepted bid response without double-bidding. |
| **Exceptions** | `1-EF`: **Self-Bidding (`bidderId == sellerId`)** — Returns `403 Forbidden`.<br>`2-EF`: **Bid Too Low / Auction Ended** — Bid recorded/rejected (`BidStatus.REJECTED`) with `400/409`.<br>`3-EF`: **Insufficient Buyer Wallet Balance for 10% Deposit** — `HOLD_BUYER` fails (`400/402`); bid rejected.<br>`4-EF`: **CAS Contention Exhausted (`> 2` retries)** — Returns `409 Conflict` with latest price so UI prompts quick re-bid. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core high-concurrency real-time action. |
| **Business Rules** | `BR-1`: **Anti-Sniping (Corrected vs Oct Spec):** `ANTI_SNIPING_WINDOW = 30 seconds`, `ANTI_SNIPING_EXTENSION = 5 minutes`, `DEFAULT_MAX_EXTENSIONS = 2`.<br>`BR-2`: `MAX_CAS_RETRIES = 2`; `BidStatus` ∈ `{ACCEPTED, WINNING, OUTBID, WON, REJECTED}`.<br>`BR-3`: `ROLE_SELLER` can bid on other sellers' auctions; only self-bidding is forbidden. |
| **Other Information** | Endpoint: `POST /api/v1/auctions/{auctionId}/bids`. Events: `auction.bid.placed.v1`, `auction.bid.outbid.v1`, `auction.extended.v1`. |
| **Assumptions** | `AS-1`: All bids are binding commitments backed by the 10% wallet deposit hold. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Bidder["Buyer / Cross-Shop Seller"]
        B1[POST /auctions/id/bids + IdempotencyKey]
    end
    subgraph AuctionSvc["auction-service"]
        A1{ACTIVE & Not Seller & Bid Valid?}
        A2{Has HELD Deposit?}
        A3[CAS Bid Update max 2 retries -> WINNING / OUTBID]
        A4{Remaining <= 30s & Extensions < 2?}
        A5[Extend endTime +5m & Emit auction.extended.v1]
        A6[Evict Cache + Push /ws/auctions + Emit Outbid/Placed]
        A7[Return 400/403/409]
    end
    subgraph UserSvc["user-service"]
        U1[HOLD_BUYER 10% Deposit]
    end
    B1 --> A1
    A1 -->|No| A7
    A1 -->|Yes| A2
    A2 -->|No| U1 --> A3
    A2 -->|Yes| A3
    A3 --> A4
    A4 -->|Yes| A5 --> A6
    A4 -->|No| A6
```

---

### UC-AUC-04 – End Auction, Reserve Evaluation, Settlement & 24h Payment Timeout

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-04` – End Auction, Reserve Evaluation, Settlement & 24h Payment Timeout |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | System Scheduler (`auction-service`) |
| **Secondary Actors** | `user-service` (Deposit Release/Forfeit & `BR-14` Penalty), `commerce-service`, `notification-service`, WebSocket |
| **Trigger** | Settlement scheduler (polls every `2000ms`) detects `ACTIVE` auctions past `endTime`, OR detects `SETTLED` auctions whose 24-hour `paymentDeadline` has expired without `order.paid.v1`. |
| **Description** | Closes ended auctions, evaluates secret `reservePrice`, settles winning auctions into `commerce-service` orders while refunding all non-winning bidders' 10% deposits, marks auctions `COMPLETED` on payment, or transitions defaulted auctions to `UNPAID` with deposit forfeiture to the Seller and `-10` reputation penalty. |
| **Preconditions** | `PRE-1`: Auction is `ACTIVE` with `endTime <= now`, OR `SETTLED` with `paymentStatus == PENDING` and `paymentDeadline <= now`. |
| **Post-conditions** | `POST-1`: Winning auction (`highestBid >= reservePrice`) → `SETTLED`, winning bid → `WON`, losing deposits → `REFUNDED` (`RELEASE_HOLD`), `auction.settled.v1` emitted (`paymentDeadline = +24h`).<br>`POST-2`: Unmet reserve or zero bids → `FAILED`, all deposits → `REFUNDED`, `auction.failed.v1` emitted.<br>`POST-3`: Payment received (`order.paid.v1`) → `COMPLETED`, winner deposit → `SETTLED` (`SETTLE_HOLD`), `auction.completed.v1` emitted.<br>`POST-4`: 24h timeout → `UNPAID`, winner deposit → `FORFEITED` to Seller, `auction.payment.timeout.v1` emitted. |
| **Normal Flow** | 1. Settlement scheduler (`settlement-ms = 2000`) finds `ACTIVE` auction with `endTime <= now`.<br>2. System checks if at least 1 bid exists AND (`reservePrice == null || highestBid >= reservePrice`) `[see 1-AF]`.<br>3. System marks highest bid `WON`, creates `AuctionSettlement` (`paymentStatus = PENDING`, `paymentDeadline = now + 24h`), transitions auction to `SETTLED`, releases all non-winning `HELD` deposits (`RELEASE_HOLD` → `REFUNDED`), pushes WebSocket update, and emits `auction.settled.v1`.<br>4. `commerce-service` creates settlement order (`UC-CS-09`). When winner pays within 24h, `AuctionInboxEventService` consumes `order.paid.v1`, marks winner deposit `SETTLED`, transitions settlement to `PAID` and auction to `COMPLETED`, and emits `auction.completed.v1` `[see 2-AF]`. |
| **Alternative Flows** | `1-AF`: **Zero Bids or Reserve Not Met** — Transitions auction to `FAILED`, refunds all `HELD` deposits (`RELEASE_HOLD`), broadcasts WebSocket update, and emits `auction.failed.v1`.<br>`2-AF`: **24-Hour Payment Timeout** — Timeout scheduler marks settlement `TIMEOUT` and auction `UNPAID`, forfeits winner's 10% deposit to Seller (`forfeitDeposit` → `FORFEITED`), and emits `auction.payment.timeout.v1` (cancelling order in `commerce-service` and deducting `-10` reputation pts in `user-service`). |
| **Exceptions** | `1-EF`: **Downstream Deposit Release Transient Failure** — Retried idempotently on next scheduler sweep using unique deposit `referenceId`. |
| **Priority** | High |
| **Frequency of Use** | High — Polls every 2 seconds for deterministic settlement SLA. |
| **Business Rules** | `BR-1`: `settlement-ms = 2000`; `DEFAULT_PAYMENT_DEADLINE = 24 hours`.<br>`BR-2`: `AuctionStatus` ∈ `{DRAFT, SCHEDULED, ACTIVE, ENDED, SETTLED, COMPLETED, UNPAID, FAILED, CANCELLED}`.<br>`BR-3`: `PaymentStatus` (settlement) ∈ `{PENDING, PAID, TIMEOUT, CANCELLED}`. |
| **Other Information** | Events emitted: `auction.settled.v1`, `auction.failed.v1`, `auction.completed.v1`, `auction.payment.timeout.v1`. Consumes: `order.paid.v1`, `order.cancelled.v1`. |
| **Assumptions** | `AS-1`: All deposit escrow calls carry deterministic `referenceId` for retry safety. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Scheduler["auction-service (2s Poll)"]
        S1[Detect ACTIVE past endTime] --> S2{Has Bids & >= Reserve?}
        S2 -->|No| S3[FAILED + Refund All Deposits + Emit auction.failed.v1]
        S2 -->|Yes| S4[SETTLED + Refund Losers + Emit auction.settled.v1 24h]
        S4 --> S5{order.paid.v1 <= 24h?}
        S5 -->|Yes| S6[SETTLE_HOLD -> COMPLETED + Emit auction.completed.v1]
        S5 -->|No| S7[UNPAID + Forfeit 10% to Seller + Emit auction.payment.timeout.v1]
    end
```

---

### UC-AUC-05 – Auction Lifecycle Configuration & System Rules

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-05` – Auction Lifecycle Configuration & System Rules |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | System Operations / Administrator |
| **Secondary Actors** | `auction-service` (`application.yml` & Domain Policies) |
| **Trigger** | Service startup or environment-variable configuration update across deployments. |
| **Description** | Centralizes externalized platform-wide auction parameters controlling duration bounds, active seller caps, anti-sniping behavior, settlement polling, and Redis read-cache TTL. |
| **Preconditions** | `PRE-1`: Valid environment variables or default `application.yml` values are provided. |
| **Post-conditions** | `POST-1`: All auction creation, bidding, caching, and settlement services enforce configured bounds consistently. |
| **Normal Flow** | 1. On startup, `auction-service` loads externalized configuration:<br>&nbsp;&nbsp;• `AUCTION_MIN_DURATION_MINUTES` (default `60`)<br>&nbsp;&nbsp;• `AUCTION_MAX_DURATION_HOURS` (default `168`)<br>&nbsp;&nbsp;• `MAX_ACTIVE_AUCTIONS_PER_SELLER` (default `5`)<br>&nbsp;&nbsp;• `ANTI_SNIPING_ENABLED` (default `true`; `30s` window, `+5m` extension, max `2`)<br>&nbsp;&nbsp;• `AUCTION_ROOM_CACHE_TTL_SECONDS` (default `3`), `failure-backoff-ms` (`3000`)<br>&nbsp;&nbsp;• `settlement-ms` (`2000`), `DEFAULT_PAYMENT_DEADLINE` (`24h`), `MANDATORY_DEPOSIT_RATE` (`0.10`). |
| **Alternative Flows** | `1-AF`: **Disable Anti-Sniping** — Setting `ANTI_SNIPING_ENABLED=false` turns off late-bid extensions globally. |
| **Exceptions** | `1-EF`: **Invalid Negative Config** — Service fails fast on startup validation. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Deployment / ops configuration. |
| **Business Rules** | `BR-1`: Configuration defaults match domain constants in `Auction.java`. |
| **Other Information** | Config file: `services/auction-service/src/main/resources/application.yml`. |
| **Assumptions** | `AS-1`: Per-auction overrides (price, increment, reserve, buyNow) are configured at creation time (`UC-AUC-01`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Ops["Deployment / Config"]
        O1[Load application.yml & Env Overrides] --> O2[Enforce Bounds in Seller/Bid/Cache/Settlement Services]
    end
```

---

### UC-AUC-06 – Cancel Auction (Seller, Admin Force-Cancel & Catalog Cascade)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-06` – Cancel Auction (Seller, Admin Force-Cancel & Catalog Cascade) |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | Seller / Administrator / `catalog-service` (Event Cascade) |
| **Secondary Actors** | `user-service` (Deposit Refund), `commerce-service`, `notification-service`, WebSocket |
| **Trigger** | Seller cancels own eligible auction, Admin force-cancels any non-terminal auction, or `catalog-service` deletes/deactivates the underlying product. |
| **Description** | Transitions an auction to `CANCELLED`, unconditionally releases every `HELD` bidder deposit (`RELEASE_HOLD`), invalidates room cache, pushes live WebSocket notice, and emits `auction.cancelled.v1`. |
| **Preconditions** | `PRE-1`: For Seller cancel: Seller owns auction and auction is cancellable (`DRAFT`, `SCHEDULED`, or `ACTIVE` with zero bids).<br>`PRE-2`: For Admin force-cancel: Caller holds `ROLE_ADMIN` and auction is not already `COMPLETED`/`CANCELLED`. |
| **Post-conditions** | `POST-1`: Auction transitions to `CANCELLED`; all `HELD` deposits transition to `REFUNDED` (`RELEASE_HOLD`).<br>`POST-2`: `auction.cancelled.v1` emitted to `commerce-service` and `notification-service`; WebSocket pushed. |
| **Normal Flow** | 1. Seller calls `POST /api/v1/seller/auctions/{id}/cancel` with optional reason `[see 1-AF, 2-AF]`.<br>2. System validates ownership and zero-bid rule for Seller.<br>3. System transitions auction to `CANCELLED`, releases any `HELD` deposits via `user-service` (`RELEASE_HOLD`), evicts Redis cache, pushes `/ws/auctions`, emits `auction.cancelled.v1`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Admin Force-Cancel** — Admin calls `POST /api/v1/admin/auctions/{id}/force-cancel` (or `/cancel`) with mandatory reason; cancels even if bids exist, refunding all `HELD` deposits immediately.<br>`2-AF`: **Catalog Product Deactivation Cascade** — `AuctionInboxEventService` receives `product.deleted.v1` or `product.status_changed.v1` (`INACTIVE`/`DELETED`/`BANNED`/`ARCHIVED`/`SUSPENDED`/`DISABLED`) and auto-cancels non-active auctions (`DRAFT`/`SCHEDULED`). |
| **Exceptions** | `1-EF`: **Seller Attempts Cancel After Bids Placed** — Returns `409 Conflict` (must escalate to Admin force-cancel).<br>`2-EF`: **Already Terminal (`COMPLETED`/`CANCELLED`)** — Returns `409 Conflict`. |
| **Priority** | High |
| **Frequency of Use** | Low — Exceptional operational / moderation action. |
| **Business Rules** | `BR-1`: Every cancellation guarantees 100% refund of all `HELD` bidder deposits.<br>`BR-2`: Sellers cannot cancel an `ACTIVE` auction that already has accepted bids. |
| **Other Information** | Endpoints: `POST /api/v1/seller/auctions/{id}/cancel`, `POST /api/v1/admin/auctions/{id}/force-cancel` (`/cancel`). Event: `auction.cancelled.v1`. |
| **Assumptions** | `AS-1`: Deposit release loops handle partial retries idempotently. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Actor["Seller / Admin / Catalog Event"]
        A1[Trigger Cancel / Force-Cancel]
    end
    subgraph AuctionSvc["auction-service"]
        S1{Authorized & Cancellable?}
        S2[Set CANCELLED + Release All HELD Deposits]
        S3[Evict Cache + Push WS + Emit auction.cancelled.v1]
        S4[Return 403/409]
    end
    A1 --> S1
    S1 -->|Yes| S2 --> S3
    S1 -->|No| S4
```

---

### UC-AUC-07 – Browse Auctions & View Live Auction Room Details

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-07` – Browse Auctions & View Live Auction Room Details |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller |
| **Secondary Actors** | Redis Read-Cache (`3s` TTL), WebSocket STOMP (`/ws/auctions`) |
| **Trigger** | User opens the Auction Marketplace list or enters a Live Auction Room. |
| **Description** | Serves high-traffic auction listings and live room snapshots using a 3-second Redis read-cache with automatic DB fallback (`3000ms` circuit backoff on Redis failure), real-time `endsInSec` countdown, WebSocket subscription for zero-latency price updates, while strictly concealing secret `reservePrice` from public Buyer views. |
| **Preconditions** | `PRE-1`: Auction is publicly visible (`SCHEDULED`, `ACTIVE`, `ENDED`, `SETTLED`, `COMPLETED`, `UNPAID`, `FAILED`, `CANCELLED`; `DRAFT` hidden from public). |
| **Post-conditions** | `POST-1`: Public summary/detail snapshot returned and client receives real-time `/ws/auctions` pushes. |
| **Normal Flow** | 1. User browses auctions via `GET /api/v1/auctions?status=&search=&page=&size=`.<br>2. User opens a live room via `GET /api/v1/auctions/{id}`.<br>3. `BuyerAuctionService` checks Redis read-cache (`room-ttl-seconds = 3`) `[see 1-AF]`, computes live `endsInSec`, strips secret `reservePrice`, and returns `BuyerAuctionDetailResponse` (including product snapshot, current price, increment, buy-now price, 10% deposit amount, inspection certificate, bid count, anti-sniping extensions).<br>4. Frontend subscribes to `/ws/auctions` to receive instant updates on bids, extensions, start, cancel, and settlement. |
| **Alternative Flows** | `1-AF`: **Redis Cache Miss or Redis Outage** — Queries PostgreSQL directly; on Redis error, enables `failure-backoff-ms = 3000` circuit backoff so room loads stay fast without timeout storms. |
| **Exceptions** | `1-EF`: **Auction Not Found or `DRAFT`** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Highest read-concurrency endpoint during closing minutes. |
| **Business Rules** | `BR-1`: `reservePrice` is NEVER exposed in `BuyerAuctionDetailResponse` (only a boolean reserve-met indicator if applicable).<br>`BR-2`: Redis cache TTL = `3s`; failure backoff = `3000ms`. |
| **Other Information** | Endpoints: `GET /api/v1/auctions`, `GET /api/v1/auctions/{id}`. WS: `/ws/auctions`. |
| **Assumptions** | `AS-1`: Write events (bid, extend, start, settle, cancel) proactively evict cached snapshots. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer"]
        U1[GET /api/v1/auctions/id & Subscribe /ws/auctions]
    end
    subgraph AuctionSvc["auction-service + Redis"]
        A1{Redis Cache Hit 3s?}
        A2[Load from PostgreSQL Fallback]
        A3[Compute endsInSec & Hide reservePrice -> Return Snapshot]
    end
    U1 --> A1
    A1 -->|Yes| A3
    A1 -->|No / Backoff| A2 --> A3
```

---

### UC-AUC-08 – View Auction Bid History

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-08` – View Auction Bid History |
| **Created By** | Auction Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-06 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller / Administrator |
| **Secondary Actors** | `auction-service` |
| **Trigger** | User views the chronological bid feed inside an auction room. |
| **Description** | Returns paginated bid records for an auction ordered newest/highest first, showing masked bidder display names, bid amounts in VND, timestamps, and statuses (`WINNING`, `OUTBID`, `WON`, `ACCEPTED`). |
| **Preconditions** | `PRE-1`: Target auction exists. |
| **Post-conditions** | `POST-1`: Paginated bid history returned without leaking private bidder PII. |
| **Normal Flow** | 1. Client calls `GET /api/v1/auctions/{id}/bids?page=0&size=20`.<br>2. System queries persisted bids for `{id}` ordered descending by timestamp/amount and returns paginated DTO. |
| **Alternative Flows** | `1-AF`: **Zero Bids Placed** — Returns empty list `[]`. |
| **Exceptions** | `1-EF`: **Auction Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Viewed in every active auction room. |
| **Business Rules** | `BR-1`: Bidder PII (email/phone) is never exposed in public bid history. |
| **Other Information** | Endpoint: `GET /api/v1/auctions/{id}/bids`. |
| **Assumptions** | `AS-1`: Real-time new bids prepend in UI via `/ws/auctions` pushes. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[GET /api/v1/auctions/id/bids]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Query Paginated Bids Desc & Mask PII -> 200 OK]
    end
    U1 --> A1
```

---

## 3. Newly Added Use Cases (`UC-AUC-09` – `UC-AUC-14`)

### UC-AUC-09 – Manage 10% Mandatory Auction Deposit & Smart Wallet Exposure

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-09` – Manage 10% Mandatory Auction Deposit & Smart Wallet Exposure |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (or Cross-Shop Seller) |
| **Secondary Actors** | `user-service` (Wallet Escrow Engine) |
| **Trigger** | Bidder proactively locks the 10% starting-price deposit before bidding (`POST /auctions/{id}/deposits`), checks their deposit status (`GET /deposits/me`), or triggers auto-hold on first bid (`UC-AUC-03`). |
| **Description** | Enforces financial commitment to eliminate fake bids by holding `10%` of `startingPrice` in the bidder's `BUYER` wallet (`AuctionDepositStatus`: `HELD → REFUNDED | SETTLED | FORFEITED`), while exposing the bidder's live deposit state to the auction room UI. |
| **Preconditions** | `PRE-1`: User is authenticated (`bidderId != auction.sellerId`) and auction is `SCHEDULED` or `ACTIVE`.<br>`PRE-2`: Buyer wallet `availableBalance >= auction.depositAmount`. |
| **Post-conditions** | `POST-1`: Deposit record persisted with `AuctionDepositStatus.HELD` and linked `walletTransactionId`.<br>`POST-2`: Bidder can place unlimited subsequent bids on the same auction without additional deposit holds. |
| **Normal Flow** | 1. Bidder inspects current deposit status via `GET /api/v1/auctions/{id}/deposits/me`.<br>2. Bidder locks deposit via `POST /api/v1/auctions/{id}/deposits` (or implicitly on first bid in `UC-AUC-03`).<br>3. `AuctionDepositService` checks if an active `HELD` deposit already exists `[see 1-AF]`; otherwise calls `user-service` (`HOLD_BUYER` with deterministic `referenceId`) and persists `HELD` deposit record.<br>4. Returns `AuctionDepositResponse` (`depositAmount`, `status = HELD`, `createdAt`). |
| **Alternative Flows** | `1-AF`: **Already Held** — Idempotently returns existing `HELD` deposit without double-holding.<br>`2-AF`: **Lifecycle Terminal States** — Loser/cancelled → `REFUNDED` (`RELEASE_HOLD`); Winner paid → `SETTLED` (`SETTLE_HOLD`); Winner 24h default → `FORFEITED` (credited to Seller). |
| **Exceptions** | `1-EF`: **Insufficient Wallet Balance** — Returns `400/402` prompting VNPay Wallet Top-Up (`UC-US-27`).<br>`2-EF`: **Seller Depositing on Own Auction** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Required once per bidder per auction. |
| **Business Rules** | `BR-1`: `MANDATORY_DEPOSIT_RATE = 0.10` (`10%` of `startingPrice`).<br>`BR-2`: `AuctionDepositStatus` ∈ `{HELD, REFUNDED, FORFEITED, SETTLED}`.<br>`BR-3`: Each bidder holds at most one deposit per auction regardless of how many times they bid. |
| **Other Information** | Endpoints: `POST /api/v1/auctions/{id}/deposits`, `GET /api/v1/auctions/{id}/deposits/me`. |
| **Assumptions** | `AS-1`: Deposit exposure is visible in the Buyer Wallet `holdBalance` (`UC-US-26`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Bidder["Bidder"]
        B1[GET /deposits/me or POST /deposits]
    end
    subgraph AuctionSvc["auction-service"]
        A1{Already HELD?}
        A2[Save AuctionDeposit HELD]
    end
    subgraph UserSvc["user-service"]
        U1{HOLD_BUYER 10% OK?}
        U2[Return Insufficient Balance 400]
    end
    B1 --> A1
    A1 -->|No| U1
    U1 -->|Yes| A2
    U1 -->|No| U2
```

---

### UC-AUC-10 – Execute Instant Buy Now Purchase on Active Auction

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-10` – Execute Instant Buy Now Purchase on Active Auction |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (or Cross-Shop Seller) |
| **Secondary Actors** | `user-service`, `commerce-service`, `notification-service`, WebSocket |
| **Trigger** | Bidder clicks "Buy Now" (submitting a bid `>= buyNowPrice`) on an `ACTIVE` auction with `buyNowPrice` enabled. |
| **Description** | Allows immediate purchase at the Seller's configured `buyNowPrice`, instantaneously holding the buyer's 10% deposit (if not yet held), ending and settling the auction, refunding all competing bidders' deposits, and triggering settlement order creation in `commerce-service`. |
| **Preconditions** | `PRE-1`: Auction is `ACTIVE`, has `buyNowPrice != null`, and caller is not the Seller.<br>`PRE-2`: Caller holds (or can hold) the 10% deposit in their `BUYER` wallet. |
| **Post-conditions** | `POST-1`: Auction immediately transitions `ACTIVE → SETTLED` with `winningPrice = buyNowPrice` and `paymentDeadline = +24h`.<br>`POST-2`: All other bidders' `HELD` deposits are immediately refunded (`RELEASE_HOLD`).<br>`POST-3`: `auction.bought_now.v1` and `auction.settled.v1` emitted; WebSocket pushed to all viewers. |
| **Normal Flow** | 1. Bidder submits `amount = buyNowPrice` to `POST /api/v1/auctions/{auctionId}/bids`.<br>2. System detects `amount >= buyNowPrice`, ensures 10% deposit is `HELD`, records winning bid (`WON`), transitions auction immediately to `SETTLED`, creates `AuctionSettlement` (`24h` deadline), and releases all competing `HELD` deposits.<br>3. System emits `auction.bought_now.v1` and `auction.settled.v1`, evicts Redis cache, pushes WebSocket closure, and directs winner to pay remaining balance (`UC-CS-10`/`UC-CS-12`). |
| **Alternative Flows** | `1-AF`: **Competing Bid Arrives Simultaneously** — CAS optimistic lock ensures only one winner succeeds; loser receives `409 Conflict` (auction ended). |
| **Exceptions** | `1-EF`: **Buy Now Not Enabled (`buyNowPrice == null`)** — Processed as regular bid (`UC-AUC-03`).<br>`2-EF`: **Insufficient Wallet Deposit** — Rejected (`400/402`); auction remains `ACTIVE`. |
| **Priority** | High |
| **Frequency of Use** | Medium — High-conversion shortcut for impatient buyers. |
| **Business Rules** | `BR-1`: Buy Now price must strictly exceed `startingPrice` (and `reservePrice` if set).<br>`BR-2`: Winner still completes remaining payment (`buyNowPrice - heldDeposit + shipping`) within 24 hours. |
| **Other Information** | Triggered via `POST /api/v1/auctions/{auctionId}/bids`. Events: `auction.bought_now.v1`, `auction.settled.v1`. |
| **Assumptions** | `AS-1`: Buy Now remains available until auction closes (or per bidding threshold rules). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Submit Buy Now >= buyNowPrice]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Hold 10% Deposit + Mark Bid WON + Set Auction SETTLED]
        A2[Refund All Competing Deposits + Emit auction.bought_now.v1 & auction.settled.v1]
    end
    subgraph Commerce["commerce-service"]
        C1[Create Settlement Order 24h Deadline]
    end
    B1 --> A1 --> A2 --> C1
```

---

### UC-AUC-11 – Auction Pre-Bid Q&A Inquiries & Inspection Certificate

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-11` – Auction Pre-Bid Q&A Inquiries & Inspection Certificate |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | `auction-service` |
| **Trigger** | Prospective bidder asks a public question about an auction item (condition, provenance, inspection certificate), and Seller posts an official answer. |
| **Description** | Provides transparent public Q&A threads attached to each auction (`InquiryStatus`: `PENDING → ANSWERED`) with character limits (`1000` chars question, `2000` chars answer) complementing the auction's inspection certificate details. |
| **Preconditions** | `PRE-1`: Auction exists and is visible.<br>`PRE-2`: Asker is authenticated (and not the Seller); Answerer is the owning Seller. |
| **Post-conditions** | `POST-1`: Inquiry created (`PENDING`) or answered (`ANSWERED`) and displayed publicly in the auction room. |
| **Normal Flow** | 1. Any viewer lists Q&A via `GET /api/v1/auctions/{auctionId}/inquiries`.<br>2. Buyer posts a question (`<= 1000 chars`) to `POST /api/v1/auctions/{auctionId}/inquiries` (`InquiryStatus.PENDING`).<br>3. Owning Seller posts answer (`<= 2000 chars`) via `PATCH /api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer` (`InquiryStatus.ANSWERED`). |
| **Alternative Flows** | `1-AF`: **Seller Updates Answer** — Seller can refine answer before auction ends. |
| **Exceptions** | `1-EF`: **Length Exceeded (`> 1000` Q / `> 2000` A)** — Returns `400 Bad Request`.<br>`2-EF`: **Non-Owner Attempting to Answer** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Increases bidder confidence on high-value auction items. |
| **Business Rules** | `BR-1`: `MAX_QUESTION_LENGTH = 1000`, `MAX_ANSWER_LENGTH = 2000`; `InquiryStatus` ∈ `{PENDING, ANSWERED}`. |
| **Other Information** | Controller: `AuctionInquiryController` (`/api/v1/auctions/{auctionId}/inquiries/**`). |
| **Assumptions** | `AS-1`: All answered Q&As are publicly visible to ensure fair information parity among bidders. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST Question <= 1000 chars]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Save PENDING Inquiry]
        A2[Save ANSWERED Inquiry -> Public Q&A]
    end
    subgraph Seller["Seller"]
        S1[PATCH Answer <= 2000 chars]
    end
    B1 --> A1 --> S1 --> A2
```

---

### UC-AUC-12 – View Personal Bid History & Auction Settlement Summary

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-12` – View Personal Bid History & Auction Settlement Summary |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (Bidder / Winner) / Seller |
| **Secondary Actors** | `auction-service` |
| **Trigger** | User opens "My Bids" to track active/outbid/won auctions, or Winner/Seller views the settlement breakdown & 24-hour payment countdown of a settled auction. |
| **Description** | Aggregates a user's personal bidding activity across all auctions (`GET /api/v1/users/me/bids`) and returns detailed settlement state (`winnerId`, `winningPrice`, `depositAmount`, `paymentDeadline`, `paymentStatus`, `orderId`) via `GET /api/v1/auctions/{id}/settlement`. |
| **Preconditions** | `PRE-1`: User is authenticated.<br>`PRE-2`: For settlement detail, auction is settled and caller is the Winner, Seller, or Admin. |
| **Post-conditions** | `POST-1`: Personal bids list or authoritative settlement summary returned. |
| **Normal Flow** | 1. Authenticated user calls `GET /api/v1/users/me/bids` to inspect all auctions participated in, current standing (`WINNING`, `OUTBID`, `WON`), deposit status, and payment deadlines.<br>2. Winner or Seller calls `GET /api/v1/auctions/{id}/settlement` to retrieve final winning price, 10% deposit offset, linked commerce `orderId`, and remaining payment window. |
| **Alternative Flows** | `1-AF`: **No Bids Yet** — Returns empty paginated response. |
| **Exceptions** | `1-EF`: **Unauthorized Viewer Requesting Settlement** — Non-winner/non-seller/non-admin receives `403 Forbidden`.<br>`2-EF`: **Auction Not Yet Settled** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Core bidder dashboard and post-win payment navigation. |
| **Business Rules** | `BR-1`: Settlement details are strictly scoped to Winner, Seller, and Admin. |
| **Other Information** | Endpoints: `GET /api/v1/users/me/bids`, `GET /api/v1/auctions/{id}/settlement`. |
| **Assumptions** | `AS-1`: Frontend links directly from settlement card to Order Payment (`UC-CS-10`/`UC-CS-12`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Bidder / Winner"]
        U1[GET /users/me/bids]
        U2[GET /auctions/id/settlement]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Return Personal Bid & Deposit Summary]
        A2[Verify Winner/Seller/Admin -> Return Settlement & 24h Deadline]
    end
    U1 --> A1
    U2 --> A2
```

---

### UC-AUC-13 – Seller Auction Dashboard & Admin Auction Statistics

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-13` – Seller Auction Dashboard & Admin Auction Statistics |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller / Administrator |
| **Secondary Actors** | `auction-service` |
| **Trigger** | Seller opens the Auction Analytics Dashboard or Admin opens Platform Auction Oversight. |
| **Description** | Provides real-time operational KPIs: Seller active slot usage (out of 5), bid engagement, settled GMV, conversion rate (`GET /api/v1/seller/dashboard`), and Admin platform-wide auction listing & status statistics (`GET /api/v1/admin/auctions`, `GET /api/v1/admin/auctions/stats`). |
| **Preconditions** | `PRE-1`: Seller holds `ROLE_SELLER`; Admin holds `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: Aggregated KPI metrics or paginated admin auction list returned. |
| **Normal Flow** | 1. Seller calls `GET /api/v1/seller/dashboard` (and `GET /api/v1/seller/auctions`) to inspect active/scheduled/settled counts and auction revenue.<br>2. Admin calls `GET /api/v1/admin/auctions/stats` and `GET /api/v1/admin/auctions` to monitor platform auction volume, active rooms, unpaid defaults, and moderation targets. |
| **Alternative Flows** | `1-AF`: **Filter Admin List by Status** — Filters by any of the 9 `AuctionStatus` values. |
| **Exceptions** | `1-EF`: **Unauthorized Role** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Daily seller & admin oversight. |
| **Business Rules** | `BR-1`: Seller dashboard strictly scopes aggregates to `sellerId == currentUserId`. |
| **Other Information** | Endpoints: `GET /api/v1/seller/dashboard`, `GET /api/v1/admin/auctions`, `GET /api/v1/admin/auctions/stats`. |
| **Assumptions** | `AS-1`: Aggregations query indexed status/seller columns. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Actor["Seller / Admin"]
        U1[GET /seller/dashboard]
        U2[GET /admin/auctions & /stats]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Aggregate Seller Auction KPIs]
        A2[Aggregate Platform Auction Stats & Filtered List]
    end
    U1 --> A1
    U2 --> A2
```

---

### UC-AUC-14 – Internal Auction Events, Deposit Verification & User Auction Stats

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-AUC-14` – Internal Auction Events, Deposit Verification & User Auction Stats |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | `commerce-service` / `catalog-service` / `user-service` |
| **Secondary Actors** | `auction-service` |
| **Trigger** | Downstream services deliver domain events (`order.paid.v1`, `order.cancelled.v1`, `product.deleted.v1`, `product.status_changed.v1`), verify a winner's held 10% deposit before VNPay checkout, or retrieve a user's auction participation metrics. |
| **Description** | Exposes `X-Internal-Token`-protected APIs maintaining cross-service financial and catalog integrity idempotently via `auction_svc.inbox_event`. |
| **Preconditions** | `PRE-1`: Request contains valid `X-Internal-Token`. |
| **Post-conditions** | `POST-1`: Incoming events processed idempotently via `inbox_event`; authoritative deposit & user stats returned. |
| **Normal Flow** | 1. **Event Ingestion (`POST /api/v1/internal/events`):** `AuctionInboxEventService` deduplicates via `inbox_event` and handles:<br>&nbsp;&nbsp;• `order.paid.v1` → settles winner deposit (`SETTLE_HOLD`), marks auction `COMPLETED`, emits `auction.completed.v1`.<br>&nbsp;&nbsp;• `order.cancelled.v1` → reconciles settlement cancellation.<br>&nbsp;&nbsp;• `product.deleted.v1` / `product.status_changed.v1` (`INACTIVE`/`DELETED`/`BANNED`/`ARCHIVED`/`SUSPENDED`/`DISABLED`) → cancels unstarted (`DRAFT`/`SCHEDULED`) auctions.<br>2. **Deposit Lookup (`GET /api/v1/internal/auctions/{auctionId}/deposits/{bidderId}`):** `commerce-service` retrieves exact `HELD` deposit amount to offset VNPay/Wallet order payment.<br>3. **User Stats (`GET /api/v1/internal/users/{userId}/auction-stats`):** Returns bids placed, auctions won, unpaid timeouts, and active holds for profile/compliance inspection. |
| **Alternative Flows** | `1-AF`: **Duplicate Event ID** — Safely ignored (`200 OK` no-op). |
| **Exceptions** | `1-EF`: **Invalid Internal Token** — Returns `401/403`.<br>`2-EF`: **No Deposit Found** — Returns `404` / zero deposit indicator. |
| **Priority** | High |
| **Frequency of Use** | High — Backbone of Auction ↔ Commerce ↔ Catalog consistency. |
| **Business Rules** | `BR-1`: `INACTIVE_PRODUCT_STATUSES` = `{INACTIVE, DELETED, BANNED, ARCHIVED, SUSPENDED, DISABLED}`.<br>`BR-2`: Active live auctions with bids are NOT disrupted by catalog metadata updates thanks to immutable product snapshots. |
| **Other Information** | Controller: `InternalAuctionEventController` (`/api/v1/internal/**`). |
| **Assumptions** | `AS-1`: All cross-service calls enforce short connect/read timeouts. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Downstream["Commerce / Catalog / User Service"]
        D1[POST /internal/events]
        D2[GET /internal/auctions/id/deposits/bidderId]
        D3[GET /internal/users/id/auction-stats]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Verify X-Internal-Token & Deduplicate inbox_event]
        A2[Complete Auction / Cancel Unstarted on Product Inactive]
        A3[Return Authoritative Held Deposit / User Stats]
    end
    D1 --> A1 --> A2
    D2 --> A3
    D3 --> A3
```
