# NEXUS FULFILLMENT SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-06-FULFILLMENT` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `Fulfillment Use Case Specification v1.4 (08 Oct 2026)` |
| **Service Scope** | `services/fulfillment-service` (Port `8086`, Schema `fulfillment_svc`, 6 REST Controllers, 13 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision, Traceability & Scope Reconciliation (v1.4 Oct 2026 → v2.0 Nov 2026 As-Built)

The October 2026 v1.4 draft assumed a centralized multi-carrier 3PL warehouse model (dual GHN + GHTK active switching, manual warehouse tablet Pick & Pack screens, 2PC `PrepareCancellation`, and Carrier Performance Analytics). The **actual November 2026 production system** operates as a **Seller-Fulfilled Marketplace** integrated with **GHN (Giao Hang Nhanh)** + centralized SKU reservation tracking (`WH_001` – `Nexus Main Warehouse`) + **Seller Inventory Management & Audit Logs**.

All implemented UCs are revised below, unimplemented/deferred v1.4 concepts are explicitly separated in Section 1.1 for honest traceability, and **5 newly implemented Use Cases (`UC-FUL-15` – `UC-FUL-19`)** are added.

| Old UC ID (v1.4) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-FUL-01` (Reserve Inventory) | **Revised** | `UC-FUL-01` | `POST /api/v1/internal/inventory/reservations` in `WH_001` (`ACTIVE` reservation status). |
| `UC-FUL-05` (Payment Confirm & Commit) | **Revised** | `UC-FUL-02` | `POST /api/v1/internal/inventory/reservations/{id}/commit` (`ACTIVE → COMMITTED`); 2PC `PrepareCancellation` removed (not implemented). |
| `UC-FUL-02` & `UC-FUL-03` (Release & Expiry) | **Consolidated** | `UC-FUL-03` | `POST /api/v1/internal/inventory/reservations/{id}/release` (`ACTIVE → RELEASED`) + expiry sweep (`ACTIVE → EXPIRED`). |
| — | **NEW / Aligned** | `UC-FUL-04` | **Sync Initial & Updated Product Variant Stock from Catalog** (`POST /api/v1/internal/events`: `catalog.product_variant_created/updated.v1` → `WH_001`). |
| `UC-FUL-08` (Shipping Quote GHN/GHTK) | **Revised** | `UC-FUL-05` | **GHN-only active adapter** (`POST /api/v1/internal/shipping/quotes`), Redis `30m` cache, `20,000g` heavy threshold, default `500g / 20×15×10 cm`, `SHADOW`/`ENFORCE` address mode. |
| `UC-FUL-09` (Create Shipment) | **Revised** | `UC-FUL-06` | `POST /api/v1/internal/shipments` triggered by Seller via `commerce-service` (`UC-CS-29`); GHN `CHOXEMHANGKHONGTHU`, `retry-limit = 1`. |
| `UC-FUL-10` (Track/Update Status) | **Split & Revised** | `UC-FUL-07`, `UC-FUL-08` | `UC-FUL-07`: GHN Webhook (`POST /api/v1/public/shipping/ghn/webhook`); `UC-FUL-08`: Order Tracking Lookup, Manual Sync (`POST /sync`) & 5-minute background poller (batch `50`). |
| `UC-FUL-12` & `UC-FUL-13` (Auction & Return Stock) | **Consolidated** | `UC-FUL-09` | Handled via reservation commit/release + Seller inventory restock adjustment (`UC-FUL-16`). |
| `UC-FUL-04, 06, 07, 11, 14` | **Deferred (Roadmap)** | See Section 1.1 | Re-reserve flow, Warehouse Staff Pick/Pack tablet UI, GHTK auto-fallback/manual carrier override, and Carrier Performance Analytics are **not implemented** in v2.0. |
| — | **NEW** | `UC-FUL-15` | **Seller View Inventory Levels & Stock Health** (`GET /api/v1/seller/inventory`: `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`). |
| — | **NEW** | `UC-FUL-16` | **Seller Single & Batch Inventory Stock Adjustment** (`POST /adjust`, `POST /batch-adjust`: `RESTOCK`, `INFLOW`, `OUTFLOW`, `DAMAGED`). |
| — | **NEW** | `UC-FUL-17` | **Seller View Inventory Movement Audit Logs** (`GET /api/v1/seller/inventory/audit-logs`). |
| — | **NEW** | `UC-FUL-18` | **Public SKU Stock Lookup & GHN Shipping Master Data** (`GET /fulfillment/inventory/{skuId}`, `/shipping/master-data/provinces`, `/wards`, 24h cache). |
| — | **NEW** | `UC-FUL-19` | **Print GHN Shipping Waybill Label (`A5`/`80X80`/`52X70`) & Cancel Shipment**. |

### 1.1 Deferred / Out-of-Scope Legacy v1.4 Specifications (Roadmap)

| Legacy ID | Legacy Title (v1.4) | Current Status in Nov 2026 Codebase |
| :--- | :--- | :--- |
| `UC-FUL-04` | Re-reserve Inventory | **Deferred** — Expired checkouts start a fresh Checkout & Reservation (`UC-CS-08`, `UC-FUL-01`). |
| `UC-FUL-06` & `UC-FUL-07` | Warehouse Pick & Pack Task UI | **Deferred** — Marketplace is Seller-fulfilled; Seller confirms order (`UC-CS-15`) and creates GHN waybill (`UC-CS-29`) directly. |
| `UC-FUL-11` | Carrier Fallback (GHTK) & Manual Carrier Override | **Deferred** — Only GHN adapter (`GhnClient`) is integrated; transient GHN errors retry once (`retry-limit = 1`). |
| `UC-FUL-14` | Carrier Performance Analytics | **Deferred** — Not implemented in v2.0. |

---

## 2. Revised Core Use Cases (`UC-FUL-01` – `UC-FUL-09`)

### UC-FUL-01 – Reserve Inventory for Order Checkout

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-01` – Reserve Inventory for Order Checkout |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` (Internal Order Placement) |
| **Secondary Actors** | `fulfillment-service`, `catalog-service` (Stock Sync) |
| **Trigger** | `commerce-service` calls `POST /api/v1/internal/inventory/reservations` during Order Placement (`UC-CS-09`). |
| **Description** | Atomically locks requested SKU quantities in warehouse `WH_001` (`Nexus Main Warehouse`), decrementing `quantity_available`, incrementing `quantity_reserved`, creating an `ACTIVE` reservation with expiry timestamp, and recording an inventory movement audit entry. |
| **Preconditions** | `PRE-1`: Request carries valid `X-Internal-Token` and unique `orderId`/idempotency key.<br>`PRE-2`: Each requested SKU has `quantity_available >= requestedQuantity` in `WH_001`. |
| **Post-conditions** | `POST-1`: Reservation persisted with `status = ACTIVE` (`ALLOCATED` items).<br>`POST-2`: `quantity_available` decremented and `quantity_reserved` incremented atomically under DB lock; stock delta synced to `catalog-service`. |
| **Normal Flow** | 1. `commerce-service` submits `orderId` and list of `{skuId, quantity}` to `POST /api/v1/internal/inventory/reservations`.<br>2. `FulfillmentInternalAuth` validates `X-Internal-Token`.<br>3. System locks inventory row(s) for `WH_001`, verifies `quantity_available >= quantity` for every SKU, deducts `quantity_available`, adds `quantity_reserved`, inserts `inventory_reservations` (`status = ACTIVE`), and logs movement.<br>4. System syncs updated available stock to `catalog-service` (`PATCH /api/v1/internal/catalog/skus/{skuId}/stock-delta`) and returns `201 Created` with `reservationId`. |
| **Alternative Flows** | `1-AF`: **Duplicate Order Reservation (Idempotent Retry)** — Existing reservation for `orderId` returned cleanly without double-deducting stock. |
| **Exceptions** | `1-EF`: **Insufficient Stock on Any Line Item** — Entire transaction rolls back (all-or-nothing) and returns `409 Conflict`.<br>`2-EF`: **Invalid Token** — Returns `401/403`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executed on every standard order placement. |
| **Business Rules** | `BR-1`: Reservation status ∈ `{ACTIVE, COMMITTED, RELEASED, EXPIRED}`.<br>`BR-2`: Multi-item reservations are atomic — partial reservation is prohibited.<br>`BR-3`: Default warehouse is `WH_001` (`Nexus Main Warehouse`). |
| **Other Information** | Endpoint: `POST /api/v1/internal/inventory/reservations`. |
| **Assumptions** | `AS-1`: Pessimistic row locking prevents overselling under concurrent flash-sale checkouts. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service"]
        C1[POST /internal/inventory/reservations]
    end
    subgraph Fulfillment["fulfillment-service (WH_001)"]
        F1{All SKUs Available >= Qty?}
        F2[Lock Rows: available -= qty, reserved += qty -> ACTIVE]
        F3[Sync Stock Delta to catalog-service -> Return reservationId]
        F4[Rollback -> Return 409 Insufficient Stock]
    end
    C1 --> F1
    F1 -->|Yes| F2 --> F3
    F1 -->|No| F4
```

---

### UC-FUL-02 – Commit Inventory Reservation on Payment Confirmation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-02` – Commit Inventory Reservation on Payment Confirmation (Revises v1.4 `UC-FUL-05`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` |
| **Secondary Actors** | `fulfillment-service` |
| **Trigger** | `commerce-service` confirms payment (`UC-CS-11` VNPay or `UC-CS-12` Wallet) and invokes `POST /api/v1/internal/inventory/reservations/{id}/commit`. |
| **Description** | Permanently converts an `ACTIVE` stock reservation into `COMMITTED`, clearing `quantity_reserved` and finalizing physical inventory deduction so the expiry sweep will never reclaim it. |
| **Preconditions** | `PRE-1`: Reservation `{id}` exists and is in `ACTIVE` status (or already `COMMITTED` for idempotency). |
| **Post-conditions** | `POST-1`: Reservation transitions `ACTIVE → COMMITTED`; `quantity_reserved` decremented permanently; movement logged. |
| **Normal Flow** | 1. `commerce-service` calls `POST /api/v1/internal/inventory/reservations/{id}/commit` with `X-Internal-Token`.<br>2. System locks reservation and inventory rows, transitions reservation to `COMMITTED`, decrements `quantity_reserved`, inserts audit movement, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Already Committed** — Idempotently returns `200 OK` without double-decrementing. |
| **Exceptions** | `1-EF`: **Reservation Already `RELEASED` or `EXPIRED`** — Returns `409 Conflict` so `commerce-service` handles late-payment reconciliation. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executed on every paid order. |
| **Business Rules** | `BR-1`: `COMMITTED` is terminal for reservation lifecycle; subsequent post-payment cancellation uses restock adjustment (`UC-FUL-09`/`UC-FUL-16`). |
| **Other Information** | Endpoint: `POST /api/v1/internal/inventory/reservations/{id}/commit`. |
| **Assumptions** | `AS-1`: Replaces v1.4 unimplemented 2PC `PrepareCancellation` protocol. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service"]
        C1[POST /internal/inventory/reservations/id/commit]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1{Status ACTIVE?}
        F2[Set COMMITTED & Decrement quantity_reserved + Audit Log]
        F3[Return 200 Idempotent or 409 Conflict]
    end
    C1 --> F1
    F1 -->|Yes| F2
    F1 -->|No| F3
```

---

### UC-FUL-03 – Release Inventory Reservation on Cancellation or Expiry

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-03` – Release Inventory Reservation on Cancellation or Expiry (Consolidates v1.4 `UC-FUL-02`, `UC-FUL-03`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` / Expiry Scheduler |
| **Secondary Actors** | `fulfillment-service`, `catalog-service` |
| **Trigger** | Buyer/System cancels an unpaid order (`POST .../release`) or a reservation exceeds its TTL. |
| **Description** | Restores reserved SKU quantities back from `quantity_reserved` to `quantity_available` in `WH_001`, updates reservation status to `RELEASED` (or `EXPIRED`), and syncs restored stock back to `catalog-service`. |
| **Preconditions** | `PRE-1`: Reservation `{id}` is in `ACTIVE` status. |
| **Post-conditions** | `POST-1`: Reservation → `RELEASED` (manual/cancel) or `EXPIRED` (scheduler); `quantity_available` restored; `catalog-service` stock synced. |
| **Normal Flow** | 1. `commerce-service` calls `POST /api/v1/internal/inventory/reservations/{id}/release` `[see 1-AF]`.<br>2. System locks rows, sets status `RELEASED`, moves `quantity_reserved → quantity_available`, records movement log, syncs stock delta to `catalog-service`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Scheduled Expiry Sweep** — Background job scans `ACTIVE` reservations past `expires_at`, marks `EXPIRED`, restores `quantity_available`, and syncs to `catalog-service`.<br>`2-AF`: **Already Released/Expired** — Returns `200 OK` idempotently. |
| **Exceptions** | `1-EF`: **Already `COMMITTED`** — Returns `409 Conflict` (paid stock cannot be released via reservation endpoint). |
| **Priority** | High |
| **Frequency of Use** | High — Prevents stock deadlocks from abandoned checkouts. |
| **Business Rules** | `BR-1`: Restored stock immediately becomes purchasable by other Buyers. |
| **Other Information** | Endpoint: `POST /api/v1/internal/inventory/reservations/{id}/release`. |
| **Assumptions** | `AS-1`: Catalog stock sync handles transient retries cleanly. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Trigger["commerce-service / Expiry Job"]
        T1[Release or Expire ACTIVE Reservation]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[Set RELEASED/EXPIRED: reserved -= qty, available += qty]
        F2[Sync Restored Stock to catalog-service]
    end
    T1 --> F1 --> F2
```

---

### UC-FUL-04 – Sync Initial & Updated Product Variant Inventory from Catalog

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-04` – Sync Initial & Updated Product Variant Inventory from Catalog |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | `catalog-service` (Outbox Relay) |
| **Secondary Actors** | `fulfillment-service` (`ProductVariantCreatedEventListener`) |
| **Trigger** | `fulfillment-service` receives `catalog.product_variant_created.v1` or `catalog.product_variant_updated.v1` at `POST /api/v1/internal/events`. |
| **Description** | Automatically provisions and updates SKU inventory records in default warehouse `WH_001` (`Nexus Main Warehouse`) whenever a Seller creates or edits a product variant in `catalog-service`, recording `INITIAL_STOCK` or `STOCK_ADJUSTMENT` movement logs idempotently via `inbox_event`. |
| **Preconditions** | `PRE-1`: Valid `X-Internal-Token` and unique `eventId`. |
| **Post-conditions** | `POST-1`: SKU inventory row exists in `fulfillment_svc` under `WH_001` with synchronized stock quantity and `PRODUCT_VARIANT` audit movement. |
| **Normal Flow** | 1. `catalog-service` Outbox Relay posts `catalog.product_variant_created.v1` or `catalog.product_variant_updated.v1` to `POST /api/v1/internal/events`.<br>2. `fulfillment-service` deduplicates via `inbox_event` (`RECEIVED → PROCESSED`).<br>3. `ProductVariantCreatedEventListener` ensures warehouse `WH_001` exists, creates or adjusts SKU stock row, writes movement log (`INITIAL_STOCK` or `STOCK_ADJUSTMENT`, reference `PRODUCT_VARIANT`), and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Duplicate Event ID** — Safely ignored (`200 OK`). |
| **Exceptions** | `1-EF`: **Invalid Token or Payload** — Returns `401/400`. |
| **Priority** | High |
| **Frequency of Use** | High — Fires on every new SKU variant published by Sellers. |
| **Business Rules** | `BR-1`: `DEFAULT_WAREHOUSE_CODE = "WH_001"`, `DEFAULT_WAREHOUSE_NAME = "Nexus Main Warehouse"`.<br>`BR-2`: Movement types: `INITIAL_STOCK`, `STOCK_ADJUSTMENT`; reference type: `PRODUCT_VARIANT`. |
| **Other Information** | Endpoint: `POST /api/v1/internal/events`. Listener: `ProductVariantCreatedEventListener.java`. |
| **Assumptions** | `AS-1`: Subsequent seller stock changes occur via Seller Inventory endpoints (`UC-FUL-16`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Catalog["catalog-service"]
        C1[Emit catalog.product_variant_created/updated.v1]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[Deduplicate inbox_event] --> F2[Upsert WH_001 SKU Inventory + Log INITIAL_STOCK/STOCK_ADJUSTMENT]
    end
    C1 --> F1
```

---

### UC-FUL-05 – Calculate Real-Time GHN Shipping Quotes

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-05` – Calculate Real-Time GHN Shipping Quotes (Revises v1.4 `UC-FUL-08`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` (Checkout & Auction Shipping Address Update) |
| **Secondary Actors** | GHN Public API, Redis Quote Cache (`30m` TTL) |
| **Trigger** | `commerce-service` calls `POST /api/v1/internal/shipping/quotes` during Checkout (`UC-CS-08`) or Auction address update (`UC-CS-17`). |
| **Description** | Validates destination address against GHN 2-level master data (`SHADOW`/`ENFORCE` mode), applies parcel defaults (`500g`, `20×15×10 cm`) and heavy-parcel routing (`>= 20,000g`), queries GHN live shipping fee & ETA API (with `30-minute` Redis caching), and returns VND shipping options. |
| **Preconditions** | `PRE-1`: Request contains valid `X-Internal-Token`, destination province/ward, and item weights/values. |
| **Post-conditions** | `POST-1`: Accurate VND shipping fee(s) and estimated delivery date(s) returned and cached for 30 minutes (`fulfillment:shipping-quote:v1:*`). |
| **Normal Flow** | 1. `commerce-service` posts origin/destination and parcel specs to `POST /api/v1/internal/shipping/quotes`.<br>2. `ShippingQuoteService` checks Redis cache (`CACHE_TTL = 30 minutes`) `[see 1-AF]`.<br>3. On cache miss, `GhnAddressValidator` resolves province/ward IDs (24h cached master data), applies default parcel specs (`500g`, `20×15×10 cm`) if omitted, selects standard or heavy GHN service (`HEAVY_THRESHOLD_GRAMS = 20,000g`), and calls GHN fee/leadtime API (`connect=3s`, `read=8s`, `retry-limit=1`).<br>4. Caches result in Redis for 30 minutes and returns VND shipping quote(s). |
| **Alternative Flows** | `1-AF`: **Redis Cache Hit** — Returns cached quote immediately without external GHN HTTP call. |
| **Exceptions** | `1-EF`: **Unmapped Destination Ward in `ENFORCE` Mode** — Returns `400 Bad Request`.<br>`2-EF`: **GHN API Timeout / Error (after 1 retry)** — Returns `502/503`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executed during every checkout session. |
| **Business Rules** | `BR-1`: Active carrier is **GHN**; heavy service threshold = `20,000 grams`; default item = `500g`, `20×15×10 cm`.<br>`BR-2`: Quote Redis TTL = `30 minutes`; GHN HTTP timeouts `3s` connect / `8s` read / `1` retry. |
| **Other Information** | Endpoint: `POST /api/v1/internal/shipping/quotes`. |
| **Assumptions** | `AS-1`: Default sender pickup address is configured via `ghn.sender.*` (`Nexus Store`, Ho Chi Minh City). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service"]
        C1[POST /internal/shipping/quotes]
    end
    subgraph Fulfillment["fulfillment-service + Redis + GHN"]
        F1{Redis Cache Hit 30m?}
        F2[Validate GHN Ward & Check >=20kg Heavy Threshold]
        F3[Call GHN Fee/ETA API 1 Retry & Cache 30m]
        F4[Return VND Shipping Options]
    end
    C1 --> F1
    F1 -->|Yes| F4
    F1 -->|No| F2 --> F3 --> F4
```

---

### UC-FUL-06 – Create GHN Shipment Waybill

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-06` – Create GHN Shipment Waybill (Revises v1.4 `UC-FUL-09`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` (On behalf of Seller `UC-CS-29`) |
| **Secondary Actors** | GHN Public API, `fulfillment-service` |
| **Trigger** | Seller triggers shipment creation for a confirmed order (`POST /api/v1/internal/shipments`). |
| **Description** | Builds a compliant GHN create-order payload (`GhnPayloadFactory`: `CHOXEMHANGKHONGTHU`, heavy service check `>= 20kg`, fallback recipient `"Nexus Customer"` if blank), dispatches to GHN API, persists shipment record (`status = CREATED`, GHN `order_code`, fee, ETA), and returns tracking metadata. |
| **Preconditions** | `PRE-1`: Valid `X-Internal-Token` and verified destination address.<br>`PRE-2`: No active non-cancelled shipment already exists for `{orderId}`. |
| **Post-conditions** | `POST-1`: GHN waybill created; `shipments` row persisted (`status = CREATED`, `carrier = GHN`, `trackingCode`). |
| **Normal Flow** | 1. `commerce-service` calls `POST /api/v1/internal/shipments` with order details, items, weight/dimensions, and recipient snapshot.<br>2. `ShipmentService` checks idempotency by `orderId` `[see 1-AF]`, builds GHN payload via `GhnPayloadFactory`, and invokes GHN create-order API (`retry-limit = 1`).<br>3. System persists shipment with GHN `order_code` (`status = CREATED`), logs initial tracking event, and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Shipment Already Exists for `orderId`** — Returns existing active shipment idempotently without creating duplicate GHN waybills. |
| **Exceptions** | `1-EF`: **GHN Rejects Address / Payload** — Returns `400/502` with GHN error message.<br>`2-EF`: **GHN Gateway Unreachable** — Returns `503 Service Unavailable`. |
| **Priority** | High |
| **Frequency of Use** | High — Executed once per fulfilled physical order. |
| **Business Rules** | `BR-1`: `GHN_REQUIRED_NOTE = CHOXEMHANGKHONGTHU`; `HEAVY_THRESHOLD_GRAMS = 20,000`; `FALLBACK_NAME = "Nexus Customer"`. |
| **Other Information** | Endpoint: `POST /api/v1/internal/shipments`. |
| **Assumptions** | `AS-1`: GHN `token` and `shop-id` are configured in `.env`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service"]
        C1[POST /internal/shipments]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1{Existing Shipment?}
        F2[Build GHN Payload & POST GHN Create Order]
        F3[Persist Shipment CREATED + GHN Tracking Code]
        F4[Return Existing Shipment]
    end
    C1 --> F1
    F1 -->|Yes| F4
    F1 -->|No| F2 --> F3
```

---

### UC-FUL-07 – Process GHN Carrier Status Webhook

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-07` – Process GHN Carrier Status Webhook (Revises v1.4 `UC-FUL-10`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | GHN Carrier Platform (Webhook) |
| **Secondary Actors** | `fulfillment-service`, `commerce-service`, `notification-service` |
| **Trigger** | GHN pushes a real-time delivery status callback to `POST /api/v1/public/shipping/ghn/webhook`. |
| **Description** | Authenticates incoming GHN webhook callbacks (`GHN_WEBHOOK_TOKEN`), deduplicates events, updates shipment status & tracking timeline, and propagates mapped status (`SHIPPED`, `DELIVERED`, `FAILED`) to `commerce-service` (`UC-CS-16`) and `notification-service`. |
| **Preconditions** | `PRE-1`: Callback passes optional/configured `GHN_WEBHOOK_TOKEN` validation and references an existing GHN `OrderCode`. |
| **Post-conditions** | `POST-1`: Shipment status & tracking history updated.<br>`POST-2`: `commerce-service` notified via `POST /api/v1/internal/orders/{orderId}/shipment-status` and Outbox emits `SHIPMENT_DELIVERED` / `SHIPMENT_FAILED`. |
| **Normal Flow** | 1. GHN posts JSON status webhook (`OrderCode`, `Status`, `Time`, `Warehouse`, `Reason`) to `POST /api/v1/public/shipping/ghn/webhook`.<br>2. `GhnWebhookController` verifies `GHN_WEBHOOK_TOKEN` (when configured) and records webhook event idempotently.<br>3. System maps GHN status (e.g., `picked`/`transporting`/`delivering` → `SHIPPED`, `delivered` → `DELIVERED`, `delivery_fail`/`return` → `FAILED`), updates `shipments` + `shipment_tracking_events`, notifies `commerce-service`, emits notification event, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Duplicate Webhook** — Safely ignored returning `200 OK`. |
| **Exceptions** | `1-EF`: **Invalid Webhook Token** — Returns `401/403`.<br>`2-EF`: **Unknown GHN OrderCode** — Logged safely returning `200/404`. |
| **Priority** | High |
| **Frequency of Use** | High — Fires at every GHN parcel scan milestone. |
| **Business Rules** | `BR-1`: Webhook handling is idempotent and monotonic (stale out-of-order scans do not regress a `DELIVERED` shipment). |
| **Other Information** | Endpoint: `POST /api/v1/public/shipping/ghn/webhook`. |
| **Assumptions** | `AS-1`: Missed webhooks are caught automatically by the 5-minute background poller (`UC-FUL-08`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph GHN["GHN Carrier"]
        G1[POST /public/shipping/ghn/webhook]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1{Valid Token & Known OrderCode?}
        F2[Update Shipment + Append Tracking Event]
        F3[Push Status to commerce-service & Emit Notification]
    end
    G1 --> F1
    F1 -->|Yes| F2 --> F3
```

---

### UC-FUL-08 – Track Shipment, Manual Sync & 5-Minute Background Poller

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-08` – Track Shipment, Manual Sync & 5-Minute Background Poller |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` / Background Sync Scheduler (`GHN_SYNC_INTERVAL_MS = 300000`) |
| **Secondary Actors** | GHN Public API, `fulfillment-service` |
| **Trigger** | Buyer/Seller requests shipment tracking (`GET .../by-order/{orderId}`), triggers manual refresh (`POST .../sync`), or the 5-minute background sync job polls GHN for up to 50 active shipments. |
| **Description** | Guarantees shipment tracking accuracy even when webhooks are delayed or blocked in local/staging networks by combining on-demand manual sync and a periodic 5-minute GHN poller (`batch-size = 50`). |
| **Preconditions** | `PRE-1`: Shipment exists for `{orderId}` (for REST calls) or `GHN_SYNC_ENABLED = true` (for background job). |
| **Post-conditions** | `POST-1`: Latest GHN tracking milestones saved and synced to `commerce-service` if status changed. |
| **Normal Flow** | 1. **View Tracking:** `commerce-service` calls `GET /api/v1/internal/shipments/by-order/{orderId}` to serve `UC-CS-16` / `UC-CS-29`.<br>2. **Manual Sync:** Caller invokes `POST /api/v1/internal/shipments/by-order/{orderId}/sync`; system queries GHN detail API live, updates milestones, and pushes any status transition to `commerce-service`.<br>3. **Background Poller:** Every `300,000 ms` (5 minutes), scheduler fetches up to `50` in-transit shipments, queries GHN status, updates DB, and pushes changes to `commerce-service`. |
| **Alternative Flows** | `1-AF`: **No Status Change on Poll** — Leaves DB unchanged without firing redundant notifications. |
| **Exceptions** | `1-EF`: **Shipment Not Found** — Returns `404 Not Found`.<br>`2-EF`: **GHN API Transient Failure on Single Item** — Poller logs error and continues remaining items in batch. |
| **Priority** | High |
| **Frequency of Use** | High — Runs every 5 minutes plus on-demand tracking views. |
| **Business Rules** | `BR-1`: `GHN_SYNC_ENABLED = true`, `GHN_SYNC_INTERVAL_MS = 300000` (5m), `batch-size = 50`. |
| **Other Information** | Endpoints: `GET /api/v1/internal/shipments/by-order/{orderId}`, `POST /api/v1/internal/shipments/by-order/{orderId}/sync`. |
| **Assumptions** | `AS-1`: Terminal shipments (`DELIVERED`, `CANCELLED`, `RETURNED`) are excluded from polling. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Trigger["REST Tracking / 5m Poller (batch 50)"]
        T1[Fetch Shipment or Poll Active Shipments]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1[Query GHN Order Detail API] --> F2{Status Changed?}
        F2 -->|Yes| F3[Update DB + Sync commerce-service]
        F2 -->|No| F4[Return Current Tracking Timeline]
    end
    T1 --> F1
```

---

### UC-FUL-09 – Auction Settlement & Return/Cancellation Inventory Reconciliation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-09` – Auction Settlement & Return/Cancellation Inventory Reconciliation (Consolidates v1.4 `UC-FUL-12`, `UC-FUL-13`) |
| **Created By** | Fulfillment Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | `commerce-service` / Seller |
| **Secondary Actors** | `fulfillment-service`, `catalog-service` |
| **Trigger** | An auction settlement order is paid/cancelled, OR a returned/damaged physical item arrives back to the Seller. |
| **Description** | Reconciles physical warehouse stock (`WH_001`) for auction-sourced orders via standard reservation/commit/release APIs and enables Sellers to restock salable returns (`RESTOCK`/`INFLOW`) or write off damaged returns (`DAMAGED`/`OUTFLOW`) with full audit trail (`UC-FUL-16`, `UC-FUL-17`). |
| **Preconditions** | `PRE-1`: SKU exists in `WH_001`. |
| **Post-conditions** | `POST-1`: Inventory counts and movement audit logs accurately reflect returned or damaged stock; `catalog-service` updated. |
| **Normal Flow** | 1. For unpaid order cancellations, `commerce-service` releases reservation (`UC-FUL-03`).<br>2. For returned physical items after shipment/dispute, Seller inspects item condition and records `RESTOCK` (if salable) or `DAMAGED` (if unsalable) via `POST /api/v1/seller/inventory/adjust` (`UC-FUL-16`).<br>3. System updates `WH_001` available stock, writes immutable movement audit entry, and syncs available stock to `catalog-service`. |
| **Alternative Flows** | `1-AF`: **Damaged Return** — Recorded with `DAMAGED` movement type without inflating sellable `quantity_available`. |
| **Exceptions** | `1-EF`: **Invalid SKU or Negative Stock** — Returns `400 Bad Request`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Reverse logistics & auction fulfillment reconciliation. |
| **Business Rules** | `BR-1`: Every stock reconciliation requires a typed movement reason (`RESTOCK`, `INFLOW`, `OUTFLOW`, `DAMAGED`) and leaves an audit log row. |
| **Other Information** | Executed via `UC-FUL-01..03` and `SellerInventoryController` (`UC-FUL-16`). |
| **Assumptions** | `AS-1`: Sellers physically inspect returned parcels before restocking. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller / Commerce"]
        S1[Inspect Returned Parcel / Cancel Order] --> S2{Salable?}
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[POST /seller/inventory/adjust RESTOCK -> Sync Catalog]
        F2[POST /seller/inventory/adjust DAMAGED -> Audit Only]
    end
    S2 -->|Yes| F1
    S2 -->|No| F2
```

---

## 3. Newly Added Fulfillment Use Cases (`UC-FUL-15` – `UC-FUL-19`)

### UC-FUL-15 – Seller View Inventory Levels & Stock Health

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-15` – Seller View Inventory Levels & Stock Health |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `fulfillment-service` |
| **Trigger** | Seller opens the Inventory Management dashboard in Seller Center. |
| **Description** | Lists the Seller's SKUs across `WH_001` showing `quantity_available`, `quantity_reserved`, effective stock (`COALESCE(inv.quantity_available, pv.stock_quantity, 0)`), and computed stock health badge (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`) with search & status filtering. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_SELLER`. |
| **Post-conditions** | `POST-1`: Paginated Seller inventory list with stock health summary returned. |
| **Normal Flow** | 1. Seller calls `GET /api/v1/seller/inventory?status=&search=&page=&size=`.<br>2. `SellerInventoryService` scopes records strictly to `sellerId == currentUserId`, evaluates health (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), and returns paginated DTO. |
| **Alternative Flows** | `1-AF`: **Filter Low/Out-of-Stock Alerts** — Seller filters `status=LOW_STOCK` or `OUT_OF_STOCK` to prioritize restocking. |
| **Exceptions** | `1-EF`: **Non-Seller Caller** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Daily seller inventory monitoring. |
| **Business Rules** | `BR-1`: Stock health states: `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`. |
| **Other Information** | Endpoint: `GET /api/v1/seller/inventory`. |
| **Assumptions** | `AS-1`: Inventory rows sync automatically when product variants are created (`UC-FUL-04`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[GET /api/v1/seller/inventory]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[Filter by sellerId + Compute IN_STOCK/LOW_STOCK/OUT_OF_STOCK -> 200 OK]
    end
    S1 --> F1
```

---

### UC-FUL-16 – Seller Single & Batch Inventory Stock Adjustment

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-16` – Seller Single & Batch Inventory Stock Adjustment |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `fulfillment-service`, `catalog-service` (Stock Sync) |
| **Trigger** | Seller restocks one or multiple SKUs, logs an outbound transfer, or writes off damaged inventory. |
| **Description** | Adjusts `quantity_available` in `WH_001` for a single SKU (`POST /adjust`) or multiple SKUs atomically (`POST /batch-adjust`) using typed movement categories (`RESTOCK`, `INFLOW`, `OUTFLOW`, `DAMAGED`), writes immutable audit logs, and synchronizes updated stock to `catalog-service`. |
| **Preconditions** | `PRE-1`: Seller holds `ROLE_SELLER` and owns every referenced SKU.<br>`PRE-2`: Resulting `quantity_available >= 0`. |
| **Post-conditions** | `POST-1`: `WH_001` stock updated, audit movement log(s) persisted, and `catalog-service` stock synced via `PATCH /api/v1/internal/catalog/skus/{skuId}/stock`. |
| **Normal Flow** | 1. Seller submits `skuId`, `movementType` (`RESTOCK`, `INFLOW`, `OUTFLOW`, `DAMAGED`), `quantityDelta`, and `note` to `POST /api/v1/seller/inventory/adjust` `[see 1-AF]`.<br>2. System verifies Seller SKU ownership, locks inventory row, validates resulting `quantity_available >= 0`, updates balance, appends movement audit log, syncs `catalog-service`, and returns updated inventory record. |
| **Alternative Flows** | `1-AF`: **Batch Adjustment** — Seller submits an array of SKU adjustments to `POST /api/v1/seller/inventory/batch-adjust`; validated and persisted atomically. |
| **Exceptions** | `1-EF`: **Would Result in Negative Available Stock** — Rejects (`400 Bad Request`) without modifying stock.<br>`2-EF`: **SKU Belongs to Another Seller** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Regular seller restocking and inventory control. |
| **Business Rules** | `BR-1`: Movement types: `RESTOCK`, `INFLOW`, `OUTFLOW`, `DAMAGED`.<br>`BR-2`: Available stock may never drop below `0`; existing `quantity_reserved` for in-flight orders is protected. |
| **Other Information** | Endpoints: `POST /api/v1/seller/inventory/adjust`, `POST /api/v1/seller/inventory/batch-adjust`. |
| **Assumptions** | `AS-1`: Catalog stock sync keeps storefront availability badges up-to-date. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[POST /seller/inventory/adjust or /batch-adjust]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1{Owner & Resulting Stock >= 0?}
        F2[Update WH_001 + Append Audit Log + Sync catalog-service]
        F3[Return 400/403]
    end
    S1 --> F1
    F1 -->|Yes| F2
    F1 -->|No| F3
```

---

### UC-FUL-17 – Seller View Inventory Movement Audit Logs

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-17` – Seller View Inventory Movement Audit Logs |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `fulfillment-service` |
| **Trigger** | Seller audits historical stock inflows, outflows, order reservations, commits, releases, and damaged write-offs. |
| **Description** | Returns a chronological, immutable ledger of all inventory movements for the Seller's SKUs, showing before/after balances, movement type, reference ID/type, actor, note, and timestamp. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_SELLER`. |
| **Post-conditions** | `POST-1`: Filtered paginated movement audit entries returned. |
| **Normal Flow** | 1. Seller calls `GET /api/v1/seller/inventory/audit-logs?skuId=&type=&page=&size=`.<br>2. System returns read-only paginated movement logs scoped strictly to the Seller's SKUs. |
| **Alternative Flows** | `1-AF`: **Filter by Specific SKU or Movement Type** — Narrows audit trail to e.g. `DAMAGED` or `RESTOCK` entries. |
| **Exceptions** | `1-EF`: **Non-Seller Access** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Stock reconciliation & shrinkage auditing. |
| **Business Rules** | `BR-1`: Inventory audit logs are append-only and cannot be edited or deleted. |
| **Other Information** | Endpoint: `GET /api/v1/seller/inventory/audit-logs`. |
| **Assumptions** | `AS-1`: Every mutation across `UC-FUL-01..04` and `UC-FUL-16` records an audit log entry. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[GET /api/v1/seller/inventory/audit-logs]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[Query Scoped Append-Only Inventory Movements -> 200 OK]
    end
    S1 --> F1
```

---

### UC-FUL-18 – Public SKU Stock Lookup & GHN Shipping Master Data

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-18` – Public SKU Stock Lookup & GHN Shipping Master Data |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Guest / Buyer / Frontend SPA |
| **Secondary Actors** | GHN Master Data API, Redis (`24h` Cache) |
| **Trigger** | Storefront PDP displays live available stock for a SKU, or Address/Checkout UI populates GHN-compatible Vietnam Provinces and Wards dropdowns. |
| **Description** | Exposes high-read public endpoints for real-time SKU availability (`GET /api/v1/fulfillment/inventory/{skuId}`) and 24-hour cached GHN Provinces & Wards master data (`GET /api/v1/shipping/master-data/provinces`, `/provinces/{provinceId}/wards`). |
| **Preconditions** | `PRE-1`: Public endpoints require no user JWT. |
| **Post-conditions** | `POST-1`: Available stock quantity or GHN administrative list returned with low latency. |
| **Normal Flow** | 1. **Stock Lookup:** PDP calls `GET /api/v1/fulfillment/inventory/{skuId}`; returns `quantityAvailable` and stock status (`IN_STOCK`/`LOW_STOCK`/`OUT_OF_STOCK`).<br>2. **Master Data:** Address form calls `GET /api/v1/shipping/master-data/provinces` (or alias `/api/v1/fulfillment/master-data/provinces`) and `GET .../provinces/{provinceId}/wards`; served from 24-hour Redis cache (`TTL = 24 hours`) backed by GHN master data API. |
| **Alternative Flows** | `1-AF`: **Cache Miss** — Fetches from GHN Master Data API and repopulates 24h Redis cache. |
| **Exceptions** | `1-EF`: **Unknown SKU or Invalid `provinceId`** — Returns `404/400`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Called on every PDP and address form render. |
| **Business Rules** | `BR-1`: GHN Provinces/Wards master data cached for `24 hours` (`Duration.ofHours(24)`). |
| **Other Information** | Controllers: `PublicInventoryController`, `ShippingMasterDataController`. |
| **Assumptions** | `AS-1`: Public stock lookup hides internal warehouse costs and seller cost metrics. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Client["SPA / Storefront"]
        C1[GET /fulfillment/inventory/skuId]
        C2[GET /shipping/master-data/provinces & /wards]
    end
    subgraph Fulfillment["fulfillment-service + Redis 24h"]
        F1[Return Public Available Qty & Stock Status]
        F2[Serve 24h Cached GHN Provinces/Wards]
    end
    C1 --> F1
    C2 --> F2
```

---

### UC-FUL-19 – Print GHN Shipping Waybill Label & Cancel Shipment

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-FUL-19` – Print GHN Shipping Waybill Label & Cancel Shipment |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | `commerce-service` (On behalf of Seller `UC-CS-29`) |
| **Secondary Actors** | GHN Public API, `fulfillment-service` |
| **Trigger** | Seller requests a printable GHN waybill label (`A5`, `80X80`, `52X70`) or cancels an unpicked GHN shipment. |
| **Description** | Generates GHN print-token label URLs in three industry thermal/paper sizes (`A5`, `80X80`, `52X70`) and executes GHN order cancellation before carrier pickup, updating local shipment status to `CANCELLED`. |
| **Preconditions** | `PRE-1`: Valid `X-Internal-Token` and existing GHN shipment for `{orderId}`.<br>`PRE-2`: For cancellation, shipment has not yet been picked up by GHN courier. |
| **Post-conditions** | `POST-1`: Printable GHN label URL/token returned, OR GHN waybill voided and shipment marked `CANCELLED`. |
| **Normal Flow** | 1. **Print Label:** `commerce-service` calls `GET /api/v1/internal/shipments/by-order/{orderId}/label?format=A5|80X80|52X70`; `GhnClient` requests GHN print token and returns direct printable label URL (`A5`, `80X80`, or `52X70`).<br>2. **Cancel Shipment:** `commerce-service` calls `POST /api/v1/internal/shipments/by-order/{orderId}/cancel`; `GhnClient` invokes GHN cancel API, marks local shipment `CANCELLED`, appends tracking event, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Default Format** — Omitted label format defaults to `A5`. |
| **Exceptions** | `1-EF`: **Parcel Already Picked Up by GHN** — GHN rejects cancellation; returns `409 Conflict`.<br>`2-EF`: **Shipment Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | High — Every physical package requires a printed GHN label before handover. |
| **Business Rules** | `BR-1`: Supported print label sizes in `GhnClient`: `A5`, `80X80`, `52X70`. |
| **Other Information** | Endpoints: `GET /api/v1/internal/shipments/by-order/{orderId}/label`, `POST /api/v1/internal/shipments/by-order/{orderId}/cancel`. |
| **Assumptions** | `AS-1`: GHN print tokens are short-lived and generated fresh on each request. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service (Seller)"]
        C1[GET /shipments/by-order/id/label]
        C2[POST /shipments/by-order/id/cancel]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1[Request GHN Print Token -> Return A5/80X80/52X70 Label URL]
        F2{Not Yet Picked Up?}
        F3[Cancel via GHN API + Set Shipment CANCELLED]
        F4[Return 409 Already Picked Up]
    end
    C1 --> F1
    C2 --> F2
    F2 -->|Yes| F3
    F2 -->|No| F4
```
