# NEXUS COMMERCE SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-03-COMMERCE` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `Nexus Commerce Service Use Case Specification v1.0 (05 Oct 2026)` |
| **Service Scope** | `services/commerce-service` (Port `8083`, Schema `commerce_svc`, 22 REST Controllers, 28 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision & Traceability Summary (v1.0 Oct 2026 → v2.0 Nov 2026 As-Built)

Major production divergences from v1.0 have been corrected (Stripe replaced by **VNPay + Dual-Wallet**, VND currency, exact `OrderStatus`/`PaymentStatus` enums, 10% auction deposit deduction, GHN shipping integration, address verification modes) and **8 major new modules** (`UC-CS-25` – `UC-CS-32`) added.

| Old UC ID (v1.0) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-CS-01..07` (Cart CRUD, Pricing, Validate, Expire, Merge) | **Consolidated** | `UC-CS-01` – `UC-CS-03` | Implemented via `CartController` (`GET /api/v1/cart`, `POST /items`, `PATCH /items/{id}`, `DELETE /items/{id}`); supports **multi-store selective checkout**, authoritative Catalog batch pricing (`30s` cache), and `CartStatus` (`ACTIVE`, `CHECKOUT`, `CONVERTED`, `EXPIRED`, `MERGED`, `ABANDONED`). |
| `UC-CS-08` (Start Checkout) | **Revised** | `UC-CS-08` | 3-step Checkout flow: `POST /api/v1/checkout` (`15m` TTL), `POST /{checkoutId}/shipping-options` (live GHN quotes), `POST /{checkoutId}/confirm-shipping` + Address Verification (`SHADOW`/`ENFORCE`). |
| `UC-CS-13` & `UC-CS-14` (Create Order: Checkout & Auction) | **Revised** | `UC-CS-09` | Unified Order Placement (`POST /api/v1/orders`, `source=CART`) & Auction Settlement Order (`POST /api/v1/orders/auction-settlement` + `auction.settled.v1`, `source=AUCTION`); initial status `PENDING_PAYMENT` (not `PENDING`). |
| `UC-CS-09` (Initiate Payment — Stripe) | **Revised** | `UC-CS-10` | Replaced Stripe with **VNPay** (`PaymentProvider`: `VNPAY`, `PAYOS`, `MOMO`); `15m` expiry, `MAX_ATTEMPTS = 3`; automatically deducts held 10% auction deposit (`totalAmount - heldDeposit`). |
| `UC-CS-10` (Process Payment Confirmation) | **Revised** | `UC-CS-11` | VNPay Return (`GET /api/v1/payments/vnpay/return`) & IPN Webhooks (`GET /vnpay/ipn`, `GET/POST /api/v1/payments/webhook/vnpay`) with HMAC-SHA512 + 2-layer idempotency (Redis `30s` lock + PostgreSQL); `PaymentStatus.SUCCEEDED`, `OrderStatus.PAID`. |
| — | **NEW** | `UC-CS-12` | **Pay Order Directly from Buyer Wallet** (`POST /api/v1/orders/{orderId}/pay-wallet`). |
| `UC-CS-11` & `UC-CS-15` (Cancel Order & Auction Timeout) | **Revised** | `UC-CS-13` | Buyer cancellation (`PATCH /api/v1/orders/{orderId}/cancel`), Payment Expiry Scheduler (`60s` poll, `2m` grace), and `auction.payment.timeout.v1` / `auction.cancelled.v1` auto-cancel. |
| `UC-CS-12` (Process Refund) | **Revised** | `UC-CS-14` | `POST /api/v1/orders/{orderId}/refund` opens a Buyer Refund Request & auto-creates a **Dispute** (`status = OPEN`) for escrow arbitration (`UC-CS-27`), refunding via `user-service` (`REFUND_BUYER`). |
| `UC-CS-16` (Seller Process Order) | **Revised** | `UC-CS-15` | `GET /api/v1/seller/orders`, `GET /{orderId}`, `PATCH /{orderId}/status` (`PAID → CONFIRMED → PROCESSING`). |
| `UC-CS-17..18` (Sync Fulfillment & Confirm Receipt) | **Revised** | `UC-CS-16` | `POST /api/v1/internal/orders/{orderId}/shipment-status` updates `SHIPPED` / `DELIVERED`; Buyer tracks via `GET /api/v1/orders/{orderId}/tracking`. |
| — | **NEW** | `UC-CS-17` | **Update Auction Order Shipping Address** (`PATCH/PUT /api/v1/orders/{orderId}/shipping-address`). |
| `UC-CS-19..20` (View Detail & History) | **Revised** | `UC-CS-18` | `GET /api/v1/orders` & `GET /api/v1/orders/{orderId}` (Buyer); `InvoiceStatus` (`DRAFT`/`ISSUED`/`VOIDED` replacing `UC-CS-24` standalone flow). |
| `UC-CS-21..24` (Admin Manage Orders & Invoice) | **Revised** | `UC-CS-19` | `GET /api/v1/admin/orders`, `GET /{orderId}`, `PATCH /{orderId}/status` + Invoice entity tracking. |
| — | **NEW** | `UC-CS-25` | **Manage & Apply Promotions / Vouchers** (Buyer, Seller Store, Admin Global/Category/Shipping). |
| — | **NEW** | `UC-CS-26` | **Submit Product Reviews, Seller Replies & Batch Review Summaries**. |
| — | **NEW** | `UC-CS-27` | **Admin Dispute Arbitration & Escrow Resolution** (+ Internal Dispute Snapshot). |
| — | **NEW** | `UC-CS-28` | **Admin Dispute Assignment & Moderator Revocation** (Synced to `notification-service` Complaint Chat). |
| — | **NEW** | `UC-CS-29` | **Seller GHN Shipment Waybill Creation, Label Printing & Cancellation**. |
| — | **NEW** | `UC-CS-30` | **Real Estate Vertical — Favorite Properties & Viewing Appointments** (`120m` min lead time). |
| — | **NEW** | `UC-CS-31` | **Real Estate Vertical — Property Offers, Counter-Offers, Deposits & Document Signing**. |
| — | **NEW** | `UC-CS-32` | **Seller & Admin Revenue Analytics, Category Backfill & Batch Product Sales Stats**. |

---

## 2. Revised Core Use Cases (`UC-CS-01` – `UC-CS-19`)

### UC-CS-01 – View Shopping Cart & Dynamic Pricing

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-01` – View Shopping Cart & Dynamic Pricing (consolidates v1.0 `UC-CS-01`, `UC-CS-05`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `catalog-service`, `fulfillment-service` |
| **Trigger** | Buyer opens the Shopping Cart drawer or Cart page. |
| **Description** | Loads the Buyer's `ACTIVE` cart grouped by Seller/Store, refreshing authoritative VND unit prices, product titles/images from `catalog-service` (cached `30s`) and stock availability flags. |
| **Preconditions** | `PRE-1`: Buyer is authenticated (`ROLE_BUYER` / `ROLE_SELLER`). |
| **Post-conditions** | `POST-1`: Cart items, subtotals in VND, and live availability status returned. |
| **Normal Flow** | 1. Buyer calls `GET /api/v1/cart`.<br>2. System retrieves Buyer's `ACTIVE` cart (or returns empty cart if none).<br>3. System fetches live SKU snapshots in batch from `catalog-service` (`GET /api/v1/internal/catalog/skus/batch`, cache `30000ms`), recalculates line totals and cart subtotal in VND, flags any inactive/out-of-stock SKUs, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Price Changed Since Added** — System displays latest authoritative catalog price and flags delta to Buyer. |
| **Exceptions** | `1-EF`: **Catalog Service Timeout (`> 8000ms`)** — Returns degraded/cached snapshot or `503 Service Unavailable`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Checked before every standard purchase. |
| **Business Rules** | `BR-1`: Cart supports items from multiple stores; Buyer may selectively check out a subset of cart item IDs.<br>`BR-2`: Catalog snapshot cache TTL is `30,000 ms`. |
| **Other Information** | Endpoint: `GET /api/v1/cart`. `CartStatus`: `ACTIVE`, `CHECKOUT`, `CONVERTED`, `EXPIRED`, `MERGED`, `ABANDONED`. |
| **Assumptions** | `AS-1`: All prices are denominated in VND. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[GET /api/v1/cart] --> B2[View Store-Grouped Cart & Live Prices]
    end
    subgraph Commerce["commerce-service"]
        C1[Load ACTIVE Cart] --> C2[Fetch Batch SKU Snapshots 30s Cache & Calc VND Totals]
    end
    B1 --> C1 --> C2 --> B2
```

---

### UC-CS-02 – Add, Update & Remove Cart Items

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-02` – Add, Update & Remove Cart Items (consolidates v1.0 `UC-CS-02`, `UC-CS-03`, `UC-CS-04`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `catalog-service`, `fulfillment-service` |
| **Trigger** | Buyer clicks "Add to Cart" on a product/variant, adjusts quantity, or removes an item. |
| **Description** | Mutates items in the Buyer's `ACTIVE` cart while validating SKU existence, active status, seller non-self-purchase, and available inventory. |
| **Preconditions** | `PRE-1`: Buyer is authenticated.<br>`PRE-2`: Target SKU is `ACTIVE` (domain `STANDARD`) with sufficient stock. |
| **Post-conditions** | `POST-1`: Cart item is added (merging quantity if SKU already present), updated, or removed; recalculated cart returned. |
| **Normal Flow** | 1. **Add:** Buyer sends `skuId` / `productId` and `quantity` (`>= 1`) to `POST /api/v1/cart/items` `[see 1-AF, 2-AF]`.<br>2. System verifies SKU via `catalog-service` and stock via `fulfillment-service`; if SKU already exists in cart, increments quantity.<br>3. System persists cart item and returns updated cart. |
| **Alternative Flows** | `1-AF`: **Update Quantity** — Buyer calls `PATCH /api/v1/cart/items/{id}` with new `quantity`; if `quantity == 0`, item is removed.<br>`2-AF`: **Remove Item** — Buyer calls `DELETE /api/v1/cart/items/{id}` to delete line item. |
| **Exceptions** | `1-EF`: **Exceeds Available Stock or Inactive SKU** — Returns `400/409`.<br>`2-EF`: **Seller Buying Own Product** — Returns `400/403`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core e-commerce interaction. |
| **Business Rules** | `BR-1`: Non-standard verticals (`JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`) use dedicated application/concierge/offer flows rather than standard cart checkout. |
| **Other Information** | Endpoints: `POST /api/v1/cart/items`, `PATCH /api/v1/cart/items/{id}`, `DELETE /api/v1/cart/items/{id}`. |
| **Assumptions** | `AS-1`: Cart mutations do not hard-reserve inventory until Order Placement (`UC-CS-09`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Add / Update / Delete Cart Item]
    end
    subgraph Commerce["commerce-service"]
        C1{SKU Active & Stock OK & Not Own Shop?}
        C2[Upsert / Delete Cart Item & Recalc Totals]
        C3[Return 400/403/409]
    end
    B1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CS-03 – Validate Cart, Handle Expiration & Merge Sessions

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-03` – Validate Cart, Handle Expiration & Merge Sessions (consolidates v1.0 `UC-CS-06`, `UC-CS-07`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | System (`commerce-service`) / Buyer |
| **Secondary Actors** | `catalog-service`, `fulfillment-service` |
| **Trigger** | Buyer initiates checkout from cart, logs in with guest cart items, or stale cart exceeds expiry threshold. |
| **Description** | Validates all selected cart items for price/stock consistency prior to checkout, transitions stale carts to `EXPIRED`/`ABANDONED`, and merges guest cart selections upon login. |
| **Preconditions** | `PRE-1`: Cart contains `>= 1` selected item. |
| **Post-conditions** | `POST-1`: Validated cart proceeds to `CHECKOUT`; converted cart transitions to `CONVERTED` after order placement. |
| **Normal Flow** | 1. During checkout initiation, system validates every selected SKU against live `catalog-service` and `fulfillment-service`.<br>2. When a Guest logs in with local cart items, SPA synchronizes items into the authenticated `ACTIVE` cart (`MERGED`).<br>3. Inactive carts past TTL transition to `EXPIRED`/`ABANDONED`. |
| **Alternative Flows** | `1-AF`: **Selective Checkout** — Unselected cart items remain in Buyer's `ACTIVE` cart after selected items convert to an order. |
| **Exceptions** | `1-EF`: **Any Selected SKU Out of Stock / Unavailable** — Checkout blocked with itemized error list (`409 Conflict`). |
| **Priority** | Medium |
| **Frequency of Use** | High — Guards every checkout start. |
| **Business Rules** | `BR-1`: `CartStatus` ∈ `{ACTIVE, CHECKOUT, CONVERTED, EXPIRED, MERGED, ABANDONED}`. |
| **Other Information** | Executed seamlessly across `CartController` and `CheckoutApplicationService`. |
| **Assumptions** | `AS-1`: Guest cart lives in browser storage until login triggers sync. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Commerce["commerce-service"]
        C1[Receive Selected Cart Items] --> C2{All SKUs Active & In Stock?}
        C2 -->|Yes| C3[Allow Checkout Transition]
        C2 -->|No| C4[Return 409 Itemized Validation Errors]
    end
```

---

### UC-CS-08 – Initialize Checkout, Query GHN Shipping Options & Confirm Shipping

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-08` – Initialize Checkout, Query GHN Shipping Options & Confirm Shipping |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `user-service` (Address Verification), `fulfillment-service` (GHN Quotes), `catalog-service` |
| **Trigger** | Buyer selects cart items and clicks "Proceed to Checkout". |
| **Description** | Orchestrates the 3-step checkout session (`15-minute` TTL): initializes checkout with address verification (`SHADOW`/`ENFORCE`) and voucher discount preview, fetches real-time GHN shipping fee quotes, and locks the chosen shipping option (`CONFIRMED`). |
| **Preconditions** | `PRE-1`: Buyer is authenticated with a valid shipping address.<br>`PRE-2`: Selected cart items pass validation (`UC-CS-03`). |
| **Post-conditions** | `POST-1`: Checkout session created (`STARTED`, expires in 15m) and updated to `CONFIRMED` once shipping is locked.<br>`POST-2`: Final VND payable breakdown (`subtotal - discount + shippingFee`) is locked for Order Placement. |
| **Normal Flow** | 1. Buyer sends selected `cartItemIds`, `shippingAddressId`, and optional `voucherCode` to `POST /api/v1/checkout`.<br>2. `CheckoutApplicationService` fetches address from `user-service`, enforces address verification mode (`SHADOW` or `ENFORCE`), validates voucher eligibility (`UC-CS-25`), and creates Checkout (`STARTED`, `DEFAULT_EXPIRATION_MINUTES = 15`).<br>3. Frontend calls `POST /api/v1/checkout/{checkoutId}/shipping-options`; `commerce-service` calls `fulfillment-service` (`POST /api/v1/internal/shipping/quotes`) to retrieve live GHN service fees & ETAs.<br>4. Buyer selects shipping option and calls `POST /api/v1/checkout/{checkoutId}/confirm-shipping`.<br>5. System locks shipping fee, updates checkout to `CONFIRMED`, and returns final order summary. |
| **Alternative Flows** | `1-AF`: **Voucher Applied (Order or Free Shipping)** — Discount (`PERCENT`/`FIXED`/`TIERED`/`SHIPPING`/`FREE_SHIPPING`) recalculates payable total before confirmation. |
| **Exceptions** | `1-EF`: **Unverified Address in `ENFORCE` Mode** — Returns `400 Bad Request` requiring address verification (`UC-US-32`).<br>`2-EF`: **Checkout Expired (> 15m)** — Transitions to `EXPIRED` (`410/400`).<br>`3-EF`: **GHN Quote Failure** — Returns `502/503` prompting retry. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executed for every standard cart order. |
| **Business Rules** | `BR-1`: `DEFAULT_EXPIRATION_MINUTES = 15`; `CheckoutStatus` ∈ `{STARTED, CONFIRMED, COMPLETED, EXPIRED, CANCELLED, FAILED}`.<br>`BR-2`: Shipping pin inclusion controlled by `nexus.address.verification.allow-user-pin-in-shipping-snapshot`. |
| **Other Information** | Endpoints: `POST /api/v1/checkout`, `POST /api/v1/checkout/{checkoutId}/shipping-options`, `POST /api/v1/checkout/{checkoutId}/confirm-shipping`. |
| **Assumptions** | `AS-1`: Buyer's selected address has valid GHN province/ward mapping. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST /api/v1/checkout] --> B2[Select GHN Shipping Option]
        B2 --> B3[POST /checkout/id/confirm-shipping]
    end
    subgraph Commerce["commerce-service"]
        C1[Verify Address + Voucher -> Checkout STARTED 15m]
        C2[Lock Shipping Fee -> Checkout CONFIRMED]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1[POST /internal/shipping/quotes -> Rates & ETA]
    end
    B1 --> C1 --> F1 --> B2 --> B3 --> C2
```

---

### UC-CS-09 – Place Order (Checkout & Auction Settlement)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-09` – Place Order (Checkout & Auction Settlement; consolidates v1.0 `UC-CS-13`, `UC-CS-14`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / System (`auction-service` via Outbox) |
| **Secondary Actors** | `fulfillment-service`, `catalog-service`, `notification-service` |
| **Trigger** | Buyer clicks "Place Order" on a `CONFIRMED` checkout, OR `commerce-service` consumes `auction.settled.v1` / winner invokes `/api/v1/orders/auction-settlement`. |
| **Description** | Atomically reserves SKU stock in `fulfillment-service` (`WH_001`), snapshots product/category/shipping details, persists the Order in `PENDING_PAYMENT` (`source = CART` or `AUCTION`), marks checkout `COMPLETED`, and emits `order.created.v1`. |
| **Preconditions** | `PRE-1`: For `CART`: Checkout is `CONFIRMED` and unexpired.<br>`PRE-2`: For `AUCTION`: Auction is `SETTLED` with valid `winnerId` and `winningPrice`. |
| **Post-conditions** | `POST-1`: Order created with `OrderStatus.PENDING_PAYMENT` and immutable line-item & address snapshots.<br>`POST-2`: Inventory reservation (`ACTIVE`) created in `fulfillment-service` (`WH_001`) for standard orders.<br>`POST-3`: `order.created.v1` emitted via Outbox. |
| **Normal Flow** | 1. Buyer submits `checkoutId` and idempotency key to `POST /api/v1/orders` `[see 1-AF]`.<br>2. System calls `fulfillment-service` (`POST /api/v1/internal/inventory/reservations`) to reserve exact quantities in `WH_001`.<br>3. System persists Order (`PENDING_PAYMENT`, `source = CART`), snapshots SKU prices & category names (for analytics), increments voucher usage, converts checkout to `COMPLETED`, removes purchased items from `ACTIVE` cart, writes `order.created.v1` to Outbox, and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Auction Settlement Order** — `AuctionOrderEventHandlerService` consumes `auction.settled.v1` (via `POST /api/v1/internal/events`) OR winner calls `POST /api/v1/orders/auction-settlement`; system idempotently creates Order (`source = AUCTION`, `PENDING_PAYMENT`), stores `heldDeposit` (10% of starting price), and links default shipping address (updatable via `UC-CS-17`). |
| **Exceptions** | `1-EF`: **Stock Reservation Failed** — `fulfillment-service` returns `409 Conflict`; order is not created and checkout marks `FAILED`.<br>`2-EF`: **Duplicate Auction Settlement** — Idempotent guard returns existing order without duplicating. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core transaction creation point. |
| **Business Rules** | `BR-1`: `OrderStatus` lifecycle: `PENDING_PAYMENT → PAID → CONFIRMED → PROCESSING → SHIPPED → DELIVERED` (terminal branches: `CANCELLED`, `REFUNDED`).<br>`BR-2`: Order `source` is strictly `CART` or `AUCTION`. |
| **Other Information** | Endpoints: `POST /api/v1/orders`, `POST /api/v1/orders/auction-settlement`, `POST /api/v1/internal/events`. |
| **Assumptions** | `AS-1`: Multi-store cart checkouts create properly scoped order/store records per seller. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Trigger["Buyer / auction-service"]
        T1{Source?}
        T2[POST /api/v1/orders]
        T3[auction.settled.v1 or POST /orders/auction-settlement]
    end
    subgraph Commerce["commerce-service"]
        C1[Reserve Stock in WH_001]
        C2[Persist Order PENDING_PAYMENT + Snapshots + Emit order.created.v1]
        C3[Idempotent Create AUCTION Order with 10% Deposit Offset]
    end
    T1 -->|CART| T2 --> C1 --> C2
    T1 -->|AUCTION| T3 --> C3
```

---

### UC-CS-10 – Initiate External Payment via VNPay

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-10` – Initiate External Payment via VNPay (Replaces v1.0 Stripe flow) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | VNPay Gateway, `auction-service` (for deposit verification) |
| **Trigger** | Buyer chooses VNPay to pay a `PENDING_PAYMENT` order. |
| **Description** | Computes the exact VND gateway payable amount (automatically deducting any held 10% auction deposit), enforces `MAX_ATTEMPTS = 3`, creates a `PENDING` Payment expiring in 15 minutes, and returns an HMAC-SHA512 signed VNPay payment redirect URL. |
| **Preconditions** | `PRE-1`: Order belongs to Buyer and is in `OrderStatus.PENDING_PAYMENT`.<br>`PRE-2`: Previous failed/expired payment attempts `< 3`. |
| **Post-conditions** | `POST-1`: Payment record persisted (`PaymentStatus.PENDING`, `PaymentProvider.VNPAY`, TTL `15 min`).<br>`POST-2`: Signed VNPay URL returned to frontend. |
| **Normal Flow** | 1. Buyer submits `orderId` and `provider = VNPAY` to `POST /api/v1/payments`.<br>2. `PaymentServiceImpl` checks order ownership, status `PENDING_PAYMENT`, and attempt count `< 3`.<br>3. For `source == AUCTION`, system verifies `heldDeposit` from `auction-service` (`GET /api/v1/internal/auctions/{auctionId}/deposits/{bidderId}`) and computes `gatewayPayable = totalAmount - heldDeposit`.<br>4. System creates Payment (`PENDING`, expires `+15m`), signs VNPay request with HMAC-SHA512, and returns payment URL + `paymentId`.<br>5. Buyer may inspect status via `GET /api/v1/payments/{paymentId}` or `GET /api/v1/payments/order/{orderId}/latest`. |
| **Alternative Flows** | `1-AF`: **Other Provider Strategy (`PAYOS` / `MOMO`)** — Provider enum supports extensible adapter resolution (`PaymentProvider`). |
| **Exceptions** | `1-EF`: **Max Attempts Exceeded (`>= 3`)** — Returns `400/429`.<br>`2-EF`: **Order Not `PENDING_PAYMENT`** — Returns `409 Conflict`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Primary external payment flow. |
| **Business Rules** | `BR-1`: `PAYMENT_EXPIRATION_MINUTES = 15`, `MAX_ATTEMPTS = 3`, `PaymentProvider` ∈ `{VNPAY, PAYOS, MOMO}`.<br>`BR-2`: Auction order VNPay amount strictly equals `totalAmount - heldDeposit` so winner never overpays the 10% deposit. |
| **Other Information** | Endpoints: `POST /api/v1/payments`, `GET /api/v1/payments/{paymentId}`, `GET /api/v1/payments/order/{orderId}/latest`. |
| **Assumptions** | `AS-1`: VNPay amount is multiplied by `100` per VNPay v2.1.0 specification. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST /api/v1/payments] --> B2[Redirect to VNPay]
    end
    subgraph Commerce["commerce-service"]
        C1{PENDING_PAYMENT & Attempts < 3?}
        C2[Calc Payable = Total - HeldDeposit if AUCTION]
        C3[Create PENDING Payment 15m & Sign HMAC-SHA512 URL]
        C4[Return 400/409/429]
    end
    B1 --> C1
    C1 -->|Yes| C2 --> C3 --> B2
    C1 -->|No| C4
```

---

### UC-CS-11 – Process Payment Confirmation via VNPay Return & IPN Webhook

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-11` – Process Payment Confirmation via VNPay Return & IPN Webhook |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | VNPay Gateway (Webhook) / Buyer Browser (Return URL) |
| **Secondary Actors** | Redis, `fulfillment-service`, `auction-service`, `user-service`, `notification-service` |
| **Trigger** | VNPay invokes IPN callback (`GET /api/v1/payments/vnpay/ipn` or `GET/POST /api/v1/payments/webhook/vnpay`) or redirects Buyer to `GET /api/v1/payments/vnpay/return`. |
| **Description** | Verifies VNPay HMAC-SHA512 signature and amount under 2-layer idempotency (Redis 30s distributed lock + PostgreSQL transaction state), transitions Payment to `SUCCEEDED` and Order to `PAID`, commits inventory reservation, and emits `order.paid.v1` (which settles auction 10% deposit). |
| **Preconditions** | `PRE-1`: Valid VNPay query/body parameters containing `vnp_TxnRef`, `vnp_Amount`, `vnp_ResponseCode`, and `vnp_SecureHash`. |
| **Post-conditions** | `POST-1`: Payment → `SUCCEEDED`, Order → `PAID`, Inventory Reservation → `COMMITTED`.<br>`POST-2`: `order.paid.v1` emitted via Outbox to `auction-service` (settles held 10% deposit → auction `COMPLETED`) and `notification-service`. |
| **Normal Flow** | 1. VNPay sends IPN (`GET/POST /api/v1/payments/webhook/vnpay` or `GET /api/v1/payments/vnpay/ipn`) or Return URL (`GET /api/v1/payments/vnpay/return`).<br>2. `PaymentWebhookServiceImpl` validates HMAC-SHA512 signature and acquires Redis distributed lock (`LOCK_TTL = 30s`) on `vnp_TxnRef`.<br>3. System checks PostgreSQL Payment state; if already `SUCCEEDED`, returns idempotent `RspCode=02`/`00` `[see 1-AF]`.<br>4. If `vnp_ResponseCode == "00"` and amount matches, system marks Payment `SUCCEEDED`, transitions Order to `PAID`, commits inventory reservation (`POST /api/v1/internal/inventory/reservations/{id}/commit`), records `order.paid.v1` in Outbox, and releases lock.<br>5. Returns VNPay IPN JSON acknowledgment (`{"RspCode":"00","Message":"Confirm Success"}`). |
| **Alternative Flows** | `1-AF`: **Duplicate IPN / Concurrent Return** — Redis lock serializes execution; second call observes `SUCCEEDED` and exits idempotently.<br>`2-AF`: **Payment Declined (`vnp_ResponseCode != "00"`)** — Marks Payment `FAILED`; Order stays `PENDING_PAYMENT` so Buyer can retry (up to 3 attempts). |
| **Exceptions** | `1-EF`: **Invalid HMAC-SHA512 Signature** — Returns `RspCode=97` (`Invalid Checksum`); order unchanged.<br>`2-EF`: **Amount Mismatch** — Returns `RspCode=04` (`Invalid Amount`). |
| **Priority** | High |
| **Frequency of Use** | Very High — Every VNPay payment settlement. |
| **Business Rules** | `BR-1`: Two-layer idempotency: Redis lock (`30s`) + PostgreSQL atomic state guard.<br>`BR-2`: `PaymentStatus` ∈ `{PENDING, SUCCEEDED, FAILED, EXPIRED, CANCELLED}`. |
| **Other Information** | Controllers: `PaymentController`, `PaymentWebhookController`. Event: `order.paid.v1`. |
| **Assumptions** | `AS-1`: Return URL and IPN URL share the exact same idempotent verification service. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph VNPay["VNPay Gateway"]
        V1[Send IPN / Return Callback]
    end
    subgraph Commerce["commerce-service + Redis"]
        C1{Valid HMAC-SHA512 & Amount?}
        C2[Acquire Redis Lock 30s & Check DB State]
        C3{Code == 00 & Not Processed?}
        C4[Payment SUCCEEDED + Order PAID + Commit WH_001 + Emit order.paid.v1]
        C5[Mark FAILED or Return Idempotent ACK]
        C6[Return RspCode 97/04]
    end
    V1 --> C1
    C1 -->|No| C6
    C1 -->|Yes| C2 --> C3
    C3 -->|Yes| C4
    C3 -->|No| C5
```

---

### UC-CS-12 – Pay Order Directly from Buyer Wallet

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-12` – Pay Order Directly from Buyer Wallet |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `user-service` (Wallet Escrow Engine), `fulfillment-service`, `auction-service`, `notification-service` |
| **Trigger** | Buyer clicks "Pay with Nexus Wallet" on a `PENDING_PAYMENT` standard or auction order. |
| **Description** | Pays an order instantaneously from the Buyer's `BUYER` wallet (`DEBIT_BUYER` for cart orders, or `SETTLE_AND_DEBIT_BUYER` for auction orders to simultaneously settle the held 10% deposit and debit the remaining 90% + shipping). |
| **Preconditions** | `PRE-1`: Order belongs to Buyer and is in `PENDING_PAYMENT`.<br>`PRE-2`: Buyer wallet `availableBalance` covers the remaining payable VND amount. |
| **Post-conditions** | `POST-1`: Buyer wallet debited (and auction 10% hold settled if `source == AUCTION`).<br>`POST-2`: Order transitions to `PAID`, inventory committed, and `order.paid.v1` emitted. |
| **Normal Flow** | 1. Buyer calls `POST /api/v1/orders/{orderId}/pay-wallet`.<br>2. System verifies order ownership and `PENDING_PAYMENT` status.<br>3. System invokes `user-service` `POST /api/v1/internal/wallets/escrow` (`DEBIT_BUYER` for `CART`, `SETTLE_AND_DEBIT_BUYER` for `AUCTION`) with order-scoped idempotency `referenceId`.<br>4. System marks Payment `SUCCEEDED` and Order `PAID`, commits inventory reservation (`WH_001`), emits `order.paid.v1`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Idempotent Retry** — Already `PAID` order returns existing paid state without double-debiting wallet. |
| **Exceptions** | `1-EF`: **Insufficient Wallet Balance** — `user-service` rejects debit (`400/409`); order stays `PENDING_PAYMENT` and Buyer is prompted to top-up (`UC-US-27`) or use VNPay (`UC-CS-10`). |
| **Priority** | High |
| **Frequency of Use** | High — Instant zero-redirect payment path. |
| **Business Rules** | `BR-1`: Auction wallet payment atomically settles 10% hold + debits remaining balance in one escrow call (`SETTLE_AND_DEBIT_BUYER`). |
| **Other Information** | Endpoint: `POST /api/v1/orders/{orderId}/pay-wallet`. |
| **Assumptions** | `AS-1`: Wallet escrow call is strictly idempotent by `referenceId`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST /api/v1/orders/id/pay-wallet]
    end
    subgraph Commerce["commerce-service"]
        C1[Check Ownership & PENDING_PAYMENT]
        C2[Order PAID + Commit WH_001 + Emit order.paid.v1]
    end
    subgraph UserSvc["user-service"]
        U1{DEBIT_BUYER / SETTLE_AND_DEBIT_BUYER OK?}
        U2[Return Insufficient Balance 400]
    end
    B1 --> C1 --> U1
    U1 -->|Yes| C2
    U1 -->|No| U2
```

---

### UC-CS-13 – Cancel Order (Buyer, Payment Expiry & Auction Timeout)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-13` – Cancel Order (Buyer, Payment Expiry & Auction Timeout; consolidates v1.0 `UC-CS-11`, `UC-CS-15`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / System Scheduler (`commerce-service`, `auction-service`) |
| **Secondary Actors** | `fulfillment-service`, `user-service`, `notification-service` |
| **Trigger** | Buyer cancels an eligible pre-shipment order, Payment Expiry Scheduler detects an unpaid order past 15m + 2m grace, or `auction-service` emits `auction.payment.timeout.v1` / `auction.cancelled.v1`. |
| **Description** | Transitions an order to `CANCELLED`, releases reserved stock in `WH_001`, cancels any unpicked GHN waybill, refunds paid funds to Buyer Wallet (`REFUND_BUYER`) if already `PAID`, and emits `order.cancelled.v1`. |
| **Preconditions** | `PRE-1`: For Buyer manual cancel: Order is in `PENDING_PAYMENT`, `PAID`, or `CONFIRMED` (before `SHIPPED`). |
| **Post-conditions** | `POST-1`: Order status → `CANCELLED`; pending payments → `CANCELLED`/`EXPIRED`.<br>`POST-2`: Stock reservation released in `fulfillment-service`; paid amount refunded to Buyer Wallet if applicable.<br>`POST-3`: `order.cancelled.v1` emitted via Outbox. |
| **Normal Flow** | 1. Buyer submits cancellation reason to `PATCH /api/v1/orders/{orderId}/cancel` `[see 1-AF, 2-AF]`.<br>2. System validates cancellable status (`PENDING_PAYMENT`/`PAID`/`CONFIRMED`).<br>3. System transitions order to `CANCELLED`, releases inventory reservation (`POST /api/v1/internal/inventory/reservations/{id}/release`), refunds Buyer Wallet via `REFUND_BUYER` if order was `PAID`, emits `order.cancelled.v1`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Payment Expiry Scheduler** — Runs every `60,000 ms` (`grace-period-minutes: 2`); marks overdue `PENDING` payments `EXPIRED`, cancels unpaid `CART` orders, and releases inventory.<br>`2-AF`: **Auction Payment Timeout / Cancel Event** — `AuctionOrderEventHandlerService` consumes `auction.payment.timeout.v1` or `auction.cancelled.v1`, cancelling the unpaid auction order automatically. |
| **Exceptions** | `1-EF`: **Order Already `SHIPPED` / `DELIVERED`** — Returns `409 Conflict` (Buyer must use Refund/Dispute flow `UC-CS-14`). |
| **Priority** | High |
| **Frequency of Use** | Medium — Regular pre-shipping cancellations and expiry sweeps. |
| **Business Rules** | `BR-1`: Payment expiry worker runs every `60s` with a `2-minute` grace period (`COMMERCE_PAYMENT_GRACE_PERIOD_MINUTES = 2`).<br>`BR-2`: Paid cancellations refund directly to Buyer Wallet (`REFUND_BUYER`). |
| **Other Information** | Endpoint: `PATCH /api/v1/orders/{orderId}/cancel`. Events: consumes `auction.payment.timeout.v1`, emits `order.cancelled.v1`. |
| **Assumptions** | `AS-1`: Inventory release and wallet refund are idempotent. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Trigger["Buyer / Expiry Scheduler / Auction Event"]
        T1[Request / Trigger Cancel]
    end
    subgraph Commerce["commerce-service"]
        C1{Order Status Cancellable?}
        C2[Order CANCELLED + Release WH_001 + Refund Wallet if PAID + Emit order.cancelled.v1]
        C3[Return 409 Use Dispute Flow]
    end
    T1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CS-14 – Request Order Refund & Auto-Create Dispute

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-14` – Request Order Refund & Auto-Create Dispute (Revises v1.0 `UC-CS-12`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `commerce-service`, `notification-service` |
| **Trigger** | Buyer requests a refund on a paid/shipped/delivered order due to non-delivery, damaged goods, or item mismatch. |
| **Description** | Captures the Buyer's refund claim and evidence, automatically opens an escrow Dispute record (`status = OPEN`), freezes Seller payout release, and enables Admin arbitration (`UC-CS-27`) and `COMPLAINT` chat mediation (`UC-NS-20`). |
| **Preconditions** | `PRE-1`: Order belongs to Buyer and is in `PAID`, `SHIPPED`, or `DELIVERED` status.<br>`PRE-2`: No open Dispute already exists for this order. |
| **Post-conditions** | `POST-1`: Refund request & Dispute (`OPEN`) persisted with unique dispute code.<br>`POST-2`: Seller and Admin notified; escrow release paused until arbitration. |
| **Normal Flow** | 1. Buyer submits refund reason, requested amount, and evidence descriptions/URLs to `POST /api/v1/orders/{orderId}/refund`.<br>2. System validates order eligibility and ensures no duplicate active dispute.<br>3. System creates Dispute (`OPEN`), pauses Seller settlement, emits notification event, and returns dispute code & status. |
| **Alternative Flows** | `1-AF`: **Buyer Opens Complaint Chat** — Buyer opens linked `COMPLAINT` chat conversation (`UC-NS-17`) to share photo evidence with Seller and assigned Moderator. |
| **Exceptions** | `1-EF`: **Order Unpaid / Already Refunded / Duplicate Dispute** — Returns `400/409`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Buyer protection workflow. |
| **Business Rules** | `BR-1`: Refund requests on post-payment orders route through Dispute Arbitration (`UC-CS-27`) to protect both Buyer and Seller. |
| **Other Information** | Endpoint: `POST /api/v1/orders/{orderId}/refund`. |
| **Assumptions** | `AS-1`: Refunds execute to Buyer Wallet (`REFUND_BUYER`) once arbitrated in Buyer's favor. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST /api/v1/orders/id/refund] --> B2[Track Dispute & Join COMPLAINT Chat]
    end
    subgraph Commerce["commerce-service"]
        C1{Eligible & No Open Dispute?}
        C2[Create OPEN Dispute + Hold Escrow + Notify]
        C3[Return 400/409]
    end
    B1 --> C1
    C1 -->|Yes| C2 --> B2
    C1 -->|No| C3
```

---

### UC-CS-15 – Seller View & Process Orders

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-15` – Seller View & Process Orders (Revises v1.0 `UC-CS-16`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `commerce-service`, `notification-service` |
| **Trigger** | Seller opens Seller Order Management to review paid orders and advance preparation status. |
| **Description** | Allows Sellers to filter incoming store orders, inspect customer shipping & line-item details, and transition paid orders (`PAID → CONFIRMED → PROCESSING`) prior to creating a GHN shipment (`UC-CS-29`). |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_SELLER` and owns the referenced order. |
| **Post-conditions** | `POST-1`: Order status updated and `order.status_changed.v1` emitted via Outbox. |
| **Normal Flow** | 1. Seller lists store orders (`GET /api/v1/seller/orders?status=...`) and opens detail (`GET /api/v1/seller/orders/{orderId}`).<br>2. Seller updates status (`PATCH /api/v1/seller/orders/{orderId}/status`, e.g., `PAID → CONFIRMED` or `PROCESSING`).<br>3. System enforces valid state machine transition, persists status, emits `order.status_changed.v1`, and returns updated order. |
| **Alternative Flows** | `1-AF`: **Proceed Directly to GHN Shipment** — After confirming, Seller invokes `UC-CS-29` (`POST /api/v1/seller/orders/{orderId}/shipment`). |
| **Exceptions** | `1-EF`: **Invalid State Transition or Foreign Seller** — Returns `400/403`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Daily merchant fulfillment operations. |
| **Business Rules** | `BR-1`: Sellers cannot mark unpaid orders as `CONFIRMED` or unilaterally mark disputes `REFUNDED`. |
| **Other Information** | Endpoints: `GET /api/v1/seller/orders`, `GET /{orderId}`, `PATCH /{orderId}/status`. Event: `order.status_changed.v1`. |
| **Assumptions** | `AS-1`: Shipping milestones (`SHIPPED`, `DELIVERED`) are driven primarily by GHN sync (`UC-CS-16`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[View Paid Store Orders] --> S2[PATCH /seller/orders/id/status]
    end
    subgraph Commerce["commerce-service"]
        C1{Owner & Valid Transition?}
        C2[Update Status + Emit order.status_changed.v1]
        C3[Return 400/403]
    end
    S2 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CS-16 – Sync Fulfillment Shipment Status & Track Order

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-16` – Sync Fulfillment Shipment Status & Track Order (Revises v1.0 `UC-CS-17`, `UC-CS-18`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | `fulfillment-service` (Internal Sync) / Buyer (Tracking View) |
| **Secondary Actors** | `user-service` (Seller Escrow Credit), `notification-service` |
| **Trigger** | `fulfillment-service` pushes a GHN status update to `commerce-service`, or Buyer opens Order Tracking. |
| **Description** | Synchronizes authoritative carrier delivery milestones into `OrderStatus` (`SHIPPED`, `DELIVERED`), triggers Seller Wallet settlement (`CREDIT_SELLER`) on delivery completion, and exposes live tracking history to Buyers. |
| **Preconditions** | `PRE-1`: Internal status update carries `X-Internal-Token`.<br>`PRE-2`: Tracking viewer is the order's Buyer, Seller, or Admin. |
| **Post-conditions** | `POST-1`: Order status reflects latest GHN milestone (`SHIPPED`/`DELIVERED`).<br>`POST-2`: On `DELIVERED`, Seller proceeds are released/credited (`CREDIT_SELLER`) and `SHIPMENT_DELIVERED` notifies Buyer. |
| **Normal Flow** | 1. `fulfillment-service` calls `POST /api/v1/internal/orders/{orderId}/shipment-status` when GHN reports pickup/transit (`SHIPPED`) or delivery (`DELIVERED`).<br>2. `commerce-service` updates order status, emits `order.status_changed.v1`, and upon `DELIVERED` (when no open dispute exists) triggers `CREDIT_SELLER` in `user-service`.<br>3. Buyer views live carrier milestones & tracking code via `GET /api/v1/orders/{orderId}/tracking`. |
| **Alternative Flows** | `1-AF`: **Delivery Failed / Returned** — `fulfillment-service` syncs failed delivery status and emits `SHIPMENT_FAILED` notification. |
| **Exceptions** | `1-EF`: **Out-of-Order Stale Webhook** — Monotonic state check ignores regressive transitions cleanly. |
| **Priority** | High |
| **Frequency of Use** | High — Fires throughout package transit. |
| **Business Rules** | `BR-1`: Escrow release to Seller is blocked if an `OPEN` dispute exists on the order. |
| **Other Information** | Endpoints: `POST /api/v1/internal/orders/{orderId}/shipment-status`, `GET /api/v1/orders/{orderId}/tracking`. |
| **Assumptions** | `AS-1`: GHN webhooks + 5-min poller guarantee timely shipment sync. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Fulfillment["fulfillment-service"]
        F1[POST /internal/orders/id/shipment-status]
    end
    subgraph Commerce["commerce-service"]
        C1[Update Order SHIPPED/DELIVERED + Emit Event]
        C2{DELIVERED & No Dispute?}
        C3[Call user-service CREDIT_SELLER]
    end
    subgraph Buyer["Buyer"]
        B1[GET /orders/id/tracking]
    end
    F1 --> C1 --> C2
    C2 -->|Yes| C3
    B1 -.-> C1
```

---

### UC-CS-17 – Update Auction Order Shipping Address

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-17` – Update Auction Order Shipping Address |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (Auction Winner) |
| **Secondary Actors** | `user-service`, `fulfillment-service` (GHN Quote) |
| **Trigger** | Auction winner selects or updates their delivery address on a newly settled `PENDING_PAYMENT` auction order before completing payment. |
| **Description** | Because auction orders are created automatically on settlement (`auction.settled.v1`), this use case lets the winner choose a verified delivery address, recalculating the GHN shipping fee and total payable balance before VNPay/Wallet payment. |
| **Preconditions** | `PRE-1`: Order belongs to Buyer, `source == AUCTION`, and status is `PENDING_PAYMENT`. |
| **Post-conditions** | `POST-1`: Order shipping snapshot, GHN shipping fee, and remaining payable total updated. |
| **Normal Flow** | 1. Winner submits `addressId` (or verified address fields) to `PATCH /api/v1/orders/{orderId}/shipping-address` (or `PUT`).<br>2. System verifies address via `user-service`, recalculates GHN shipping fee via `fulfillment-service`, updates order snapshot & `totalAmount`, and returns updated order ready for payment. |
| **Alternative Flows** | `1-AF`: **No Change Before Payment** — Order uses winner's default verified shipping address fetched during settlement. |
| **Exceptions** | `1-EF`: **Order Already `PAID` or Non-Owner** — Returns `409/403`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Used on nearly every won auction checkout. |
| **Business Rules** | `BR-1`: Address edits are permitted only while `OrderStatus == PENDING_PAYMENT`. |
| **Other Information** | Endpoint: `PATCH` / `PUT /api/v1/orders/{orderId}/shipping-address`. |
| **Assumptions** | `AS-1`: Winner has at least one verified address in `user-service`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Winner["Buyer (Winner)"]
        W1[PATCH /orders/id/shipping-address]
    end
    subgraph Commerce["commerce-service"]
        C1{Owner & PENDING_PAYMENT?}
        C2[Verify Address + Recalc GHN Shipping Fee + Save]
        C3[Return 403/409]
    end
    W1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CS-18 – Buyer View Order History & Details

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-18` – Buyer View Order History & Details (consolidates v1.0 `UC-CS-19`, `UC-CS-20`, `UC-CS-24`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `commerce-service` |
| **Trigger** | Buyer navigates to "My Orders" or opens a specific order receipt/detail view. |
| **Description** | Returns paginated Buyer orders filterable by `OrderStatus` and `source` (`CART`/`AUCTION`), along with complete line items, payment/deposit breakdown, shipping snapshot, and invoice metadata (`InvoiceStatus`: `DRAFT`, `ISSUED`, `VOIDED`). |
| **Preconditions** | `PRE-1`: Buyer is authenticated. |
| **Post-conditions** | `POST-1`: Scoped Buyer orders or full order detail DTO returned. |
| **Normal Flow** | 1. Buyer calls `GET /api/v1/orders?status=&page=&size=` to view paginated order history.<br>2. Buyer opens an order via `GET /api/v1/orders/{orderId}` to inspect items, VNPay/Wallet payment summary, auction 10% deposit offset, shipment code, and invoice details. |
| **Alternative Flows** | `1-AF`: **Empty History** — Returns empty page `[]`. |
| **Exceptions** | `1-EF`: **Accessing Another Buyer's Order** — Returns `403/404`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core post-purchase customer experience. |
| **Business Rules** | `BR-1`: Strict ownership filter `order.buyerId == currentUserId`. |
| **Other Information** | Endpoints: `GET /api/v1/orders`, `GET /api/v1/orders/{orderId}`. |
| **Assumptions** | `AS-1`: Denormalized item snapshots ensure past orders display accurately even if products are later edited/deleted. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[GET /api/v1/orders] --> B2[GET /api/v1/orders/id]
    end
    subgraph Commerce["commerce-service"]
        C1[Return Paginated Buyer Orders & Full Order/Invoice Detail]
    end
    B1 --> C1 --> B2
```

---

### UC-CS-19 – Admin Manage Orders & Override Status

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-19` – Admin Manage Orders & Override Status (consolidates v1.0 `UC-CS-21`–`UC-CS-23`) |
| **Created By** | Commerce Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-05 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `commerce-service`, `notification-service` |
| **Trigger** | Administrator monitors platform orders, investigates anomalies, or overrides an order status. |
| **Description** | Provides full cross-store administrative order search, detail inspection, and audited manual status overrides. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: Order status updated and `order.status_changed.v1` emitted with audit metadata. |
| **Normal Flow** | 1. Admin filters all orders via `GET /api/v1/admin/orders` and inspects detail via `GET /api/v1/admin/orders/{orderId}`.<br>2. Admin applies status update via `PATCH /api/v1/admin/orders/{orderId}/status` with justification.<br>3. System persists override, emits `order.status_changed.v1`, and returns updated order. |
| **Alternative Flows** | `1-AF`: **Dispute Arbitration** — Financial refunds/escrow releases are performed via `UC-CS-27`. |
| **Exceptions** | `1-EF`: **Invalid Status / Non-Admin** — Returns `400/403`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Operational oversight. |
| **Business Rules** | `BR-1`: Status must be a valid `OrderStatus` enum value. |
| **Other Information** | Endpoints: `GET /api/v1/admin/orders`, `GET /{orderId}`, `PATCH /{orderId}/status`. |
| **Assumptions** | `AS-1`: Admin order analytics are handled in `UC-CS-32`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[Filter /admin/orders & Inspect] --> A2[PATCH /admin/orders/id/status]
    end
    subgraph Commerce["commerce-service"]
        C1[Validate ROLE_ADMIN + Update Order + Emit Event]
    end
    A2 --> C1
```

---

## 3. Newly Added Use Cases (`UC-CS-25` – `UC-CS-32`)

### UC-CS-25 – Manage & Apply Promotions / Vouchers (Buyer, Seller & Admin)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-25` – Manage & Apply Promotions / Vouchers (Buyer, Seller & Admin) |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator / Seller / Buyer |
| **Secondary Actors** | `commerce-service`, `notification-service` |
| **Trigger** | Admin creates platform-wide (`GLOBAL`/`CATEGORY`/`SHIPPING`) vouchers, Seller creates Store-scoped vouchers, or Buyer discovers active vouchers during checkout. |
| **Description** | Complete promotion engine supporting multiple discount types (`PERCENT`, `FIXED`, `PERCENTAGE`, `FIXED_AMOUNT`, `TIERED`, `SHIPPING`, `FREE_SHIPPING`), usage limits, validity windows, status toggles, and real-time checkout validation. |
| **Preconditions** | `PRE-1`: Admin holds `ROLE_ADMIN` (for global/category/shipping coupons); Seller holds `ROLE_SELLER` (for own store coupons). |
| **Post-conditions** | `POST-1`: Promotion created/updated/toggled/deleted and `VOUCHER_CREATED`/`UPDATED`/`DELETED` emitted.<br>`POST-2`: Active eligible vouchers are discoverable by Buyers at checkout. |
| **Normal Flow** | 1. **Admin:** Manages platform coupons via `GET/POST /api/v1/admin/promotions`, `GET/PUT/DELETE /{id}`, `PATCH /{id}/status` (`sellerId == null`, `scope` ∈ `{GLOBAL, CATEGORY, SHIPPING}`).<br>2. **Seller:** Manages store coupons via `GET/POST /api/v1/seller/promotions`, `GET/PUT/DELETE /{id}`, `PATCH /{id}/status` (scoped strictly to Seller's `sellerId`).<br>3. **Buyer:** Discovers active/applicable vouchers via `GET /api/v1/promotions`, `/available`, `/active` and supplies voucher code in `POST /api/v1/checkout` (`UC-CS-08`). |
| **Alternative Flows** | `1-AF`: **Pause / Resume Campaign** — Admin or Seller toggles voucher status via `PATCH /{id}/status` without deleting usage history. |
| **Exceptions** | `1-EF`: **Duplicate Voucher Code or Invalid Date/Discount** — Returns `400/409`.<br>`2-EF`: **Seller Modifying Global or Another Store's Voucher** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Marketing campaigns & everyday checkout discounts. |
| **Business Rules** | `BR-1`: Supported `discount_type` values: `PERCENT`, `FIXED`, `PERCENTAGE`, `FIXED_AMOUNT`, `TIERED`, `SHIPPING`, `FREE_SHIPPING`.<br>`BR-2`: DB constraint enforces `creator_role = 'ADMIN' AND seller_id IS NULL AND scope IN ('GLOBAL','CATEGORY','SHIPPING')` for platform vouchers. |
| **Other Information** | Controllers: `PromotionController`, `SellerPromotionController`, `AdminPromotionController`. |
| **Assumptions** | `AS-1`: Usage counters decrement/increment atomically on order creation/cancellation. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Creator["Admin / Seller"]
        CR1[Create / Update / Toggle Voucher]
    end
    subgraph Commerce["commerce-service"]
        C1[Validate Scope, Dates & Discount Type -> Save + Notify]
        C2[Serve /promotions/available & Apply at Checkout]
    end
    subgraph Buyer["Buyer"]
        B1[Browse Active Vouchers & Apply at Checkout]
    end
    CR1 --> C1 --> C2 --> B1
```

---

### UC-CS-26 – Submit Product Reviews, Seller Replies & Batch Review Summaries

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-26` – Submit Product Reviews, Seller Replies & Batch Review Summaries |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | `commerce-service` |
| **Trigger** | Buyer submits a verified-purchase product review after delivery, Seller replies publicly, or Storefront fetches rating summaries in batch. |
| **Description** | Captures verified product-level star ratings (1–5), text comments, and photos; supports one official Seller reply per review; and provides high-throughput batch summary APIs for product cards and seller profiles. |
| **Preconditions** | `PRE-1`: Buyer purchased and received (`DELIVERED`) the referenced product.<br>`PRE-2`: For reply, caller is the owning `ROLE_SELLER`. |
| **Post-conditions** | `POST-1`: Review or Seller reply persisted; aggregated product/seller rating metrics updated. |
| **Normal Flow** | 1. Buyer submits `orderId`, `productId`, `rating` (1–5), and `comment` to `POST /api/v1/reviews` (and views own reviews via `GET /api/v1/reviews/me`).<br>2. Storefront queries `GET /api/v1/products/{productId}/reviews`, `GET /api/v1/products/{productId}/reviews/summary`, `GET /api/v1/reviews/sellers/{sellerId}/summary`, and `GET /api/v1/reviews/summary/batch`.<br>3. Seller posts a public reply via `POST /api/v1/reviews/{reviewId}/reply`. |
| **Alternative Flows** | `1-AF`: **No Reviews Yet** — Summary endpoint returns `averageRating = 0`, `reviewCount = 0`. |
| **Exceptions** | `1-EF`: **Unverified Purchase or Duplicate Review** — Returns `400/409`.<br>`2-EF`: **Non-Owner Seller Replying** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Displayed on every product card and PDP. |
| **Business Rules** | `BR-1`: Only verified delivered purchases may submit a review; star rating must be `1..5`. |
| **Other Information** | Controller: `ProductReviewController` (`/api/v1/reviews/**`, `/api/v1/products/{productId}/reviews/**`). |
| **Assumptions** | `AS-1`: Partner trust reputation is tracked separately in `user-service` (`UC-US-15`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[POST /api/v1/reviews]
    end
    subgraph Commerce["commerce-service"]
        C1{Delivered Purchase & Not Duplicate?}
        C2[Save Review & Serve Batch Summaries]
        C3[Save Seller Reply]
    end
    subgraph Seller["Seller"]
        S1[POST /api/v1/reviews/id/reply]
    end
    B1 --> C1
    C1 -->|Yes| C2 --> S1 --> C3
```

---

### UC-CS-27 – Admin Dispute Arbitration & Escrow Resolution

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-27` – Admin Dispute Arbitration & Escrow Resolution |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service` (Wallet Escrow), `notification-service` |
| **Trigger** | Administrator resolves an `OPEN` order dispute after inspecting evidence and `COMPLAINT` chat transcripts. |
| **Description** | Executes binding escrow arbitration on a disputed order — either refunding the Buyer (`REFUND_BUYER`, order → `REFUNDED`) or force-releasing escrow funds to the Seller (`CREDIT_SELLER`) — and serves authoritative dispute snapshots internally to `notification-service`. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`.<br>`PRE-2`: Dispute exists in `OPEN` status. |
| **Post-conditions** | `POST-1`: Dispute marked resolved with decision & reasoning.<br>`POST-2`: `user-service` executes `REFUND_BUYER` or `CREDIT_SELLER` idempotently; order updated (`REFUNDED` if refunded); Buyer & Seller notified. |
| **Normal Flow** | 1. Admin lists disputes (`GET /api/v1/admin/disputes`) and opens detail (`GET /api/v1/admin/disputes/{code}`).<br>2. Admin submits binding decision (`REFUND_BUYER` or `RELEASE_SELLER`) and rationale to `POST /api/v1/admin/disputes`.<br>3. `commerce-service` invokes `user-service` `POST /api/v1/internal/wallets/escrow` (`REFUND_BUYER` or `CREDIT_SELLER`), updates Dispute and Order status (`REFUNDED` on buyer win), and emits `order.refunded.v1` / notification events. |
| **Alternative Flows** | `1-AF`: **Internal Dispute Snapshot** — `notification-service` calls `GET /api/v1/internal/commerce/disputes/{identifier}` (`InternalDisputeController`) to validate `COMPLAINT` chat rooms. |
| **Exceptions** | `1-EF`: **Dispute Already Resolved** — Returns `409 Conflict`.<br>`2-EF`: **Escrow Settlement Failure** — Rolls back dispute closure and returns `502/503`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Critical financial trust & safety control. |
| **Business Rules** | `BR-1`: Every resolved dispute executes exactly one deterministic financial outcome (`REFUND_BUYER` or `CREDIT_SELLER`) using dispute-scoped `referenceId`. |
| **Other Information** | Controllers: `AdminDisputeController`, `InternalDisputeController`. |
| **Assumptions** | `AS-1`: Dispute evidence is collected in both refund request and linked `COMPLAINT` chat room. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[Inspect /admin/disputes/code] --> A2[Submit Arbitration Decision]
    end
    subgraph Commerce["commerce-service"]
        C1{Dispute OPEN?}
        C2[Call user-service Escrow REFUND_BUYER / CREDIT_SELLER]
        C3[Close Dispute + Update Order + Notify Parties]
    end
    A2 --> C1
    C1 -->|Yes| C2 --> C3
```

---

### UC-CS-28 – Admin Dispute Assignment & Moderator Revocation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-28` – Admin Dispute Assignment & Moderator Revocation |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator (with `DISPUTE_ASSIGN` permission) |
| **Secondary Actors** | `user-service` (Authorization Check), `notification-service` (Chat Sync) |
| **Trigger** | Privileged Admin assigns or revokes an `ADMIN` or `MODERATOR` on a specific dispute case. |
| **Description** | Manages active dispute handlers (`ACTIVE`/`REVOKED`), audits every `ASSIGNED`/`REASSIGNED`/`REVOKED` action, and synchronizes active assignees in real time into `notification-service`'s `COMPLAINT` chat room (`UC-NS-20`). |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN` AND active `DISPUTE_ASSIGN` permission verified live via `user-service` (`UC-US-18`). |
| **Post-conditions** | `POST-1`: Assignment record persisted (`ACTIVE` or `REVOKED`) with audit trail.<br>`POST-2`: `notification-service` `COMPLAINT` chat room participants synchronized via `/api/v1/internal/chat/disputes/{code}/assignments/sync`. |
| **Normal Flow** | 1. Admin views current assignments via `GET /api/v1/admin/disputes/{identifier}/assignments`.<br>2. Admin assigns a staff member (`assignmentRole`: `ADMIN` or `MODERATOR`) via `POST /api/v1/admin/disputes/{identifier}/assignments` `[see 1-AF]`.<br>3. `DisputeAssignmentServiceImpl` verifies caller's `DISPUTE_ASSIGN` permission via `user-service`, saves `ACTIVE` assignment + audit entry (`ASSIGNED`/`REASSIGNED`), and triggers `notification-service` chat sync.<br>4. Returns `200/201` with assignment details. |
| **Alternative Flows** | `1-AF`: **Revoke Assignment** — Admin calls `DELETE /api/v1/admin/disputes/{identifier}/assignments/{assignmentId}`; marks `REVOKED`, logs audit (`REVOKED`), and syncs participant removal to `notification-service`. |
| **Exceptions** | `1-EF`: **Caller Lacks `DISPUTE_ASSIGN`** — Returns `403 Forbidden`.<br>`2-EF`: **Dispute Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Dispute operations management. |
| **Business Rules** | `BR-1`: `assignment_role` ∈ `{ADMIN, MODERATOR}`; `status` ∈ `{ACTIVE, REVOKED}`; audit `action` ∈ `{ASSIGNED, REASSIGNED, REVOKED}`. |
| **Other Information** | Controller: `AdminDisputeAssignmentController` (`/api/v1/admin/disputes/{identifier}/assignments/**`). |
| **Assumptions** | `AS-1`: Chat sync tolerates retries if `notification-service` is momentarily unavailable. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Privileged Admin"]
        A1[POST / DELETE Dispute Assignment]
    end
    subgraph Commerce["commerce-service"]
        C1[Verify DISPUTE_ASSIGN via user-service]
        C2[Persist ACTIVE/REVOKED + Audit Log]
    end
    subgraph Notif["notification-service"]
        N1[Sync Assignees to COMPLAINT Chat Room]
    end
    A1 --> C1 --> C2 --> N1
```

---

### UC-CS-29 – Seller GHN Shipment Waybill Creation, Label Printing & Cancellation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-29` – Seller GHN Shipment Waybill Creation, Label Printing & Cancellation |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `fulfillment-service`, GHN Logistics API |
| **Trigger** | Seller creates a GHN shipping waybill for a confirmed order, downloads/prints a thermal/A5 label, or cancels an unpicked waybill. |
| **Description** | Exposes seller-facing shipment controls in `commerce-service` backed by `fulfillment-service`'s GHN adapter (`UC-FUL-06`, `UC-FUL-19`), enforcing seller ownership and valid order states. |
| **Preconditions** | `PRE-1`: Seller owns `{orderId}` and order is `PAID`/`CONFIRMED`/`PROCESSING`. |
| **Post-conditions** | `POST-1`: GHN waybill created and tracking code attached to order; printable label URL/PDF served (`A5`, `80X80`, `52X70`). |
| **Normal Flow** | 1. Seller calls `POST /api/v1/seller/orders/{orderId}/shipment` with parcel dimensions/weight/note.<br>2. `commerce-service` validates ownership & order status and calls `fulfillment-service` (`POST /api/v1/internal/shipments`).<br>3. Seller inspects shipment via `GET /api/v1/seller/orders/{orderId}/shipment` and prints waybill label via `GET /api/v1/seller/orders/{orderId}/shipment/label?format=A5|80X80|52X70` `[see 1-AF]`. |
| **Alternative Flows** | `1-AF`: **Cancel Waybill** — Before GHN pickup, Seller calls `POST /api/v1/seller/orders/{orderId}/shipment/cancel` → proxies to `fulfillment-service` to void GHN order. |
| **Exceptions** | `1-EF`: **Order Unpaid / Already Shipped** — Returns `409 Conflict`.<br>`2-EF`: **GHN API Error** — Returns `502 Bad Gateway` with GHN reason. |
| **Priority** | High |
| **Frequency of Use** | High — Daily order dispatch workflow. |
| **Business Rules** | `BR-1`: Label formats supported: `A5`, `80X80`, `52X70`.<br>`BR-2`: Waybill cancellation is permitted only prior to carrier pickup. |
| **Other Information** | Controller: `SellerShipmentController` (`/api/v1/seller/orders/{orderId}/shipment/**`). |
| **Assumptions** | `AS-1`: Default parcel specs (`500g`, `20×15×10 cm`) apply when omitted. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[POST /seller/orders/id/shipment] --> S2[GET /label A5/80X80/52X70 or POST /cancel]
    end
    subgraph Commerce["commerce-service"]
        C1[Verify Owner & Order Status -> Proxy to Fulfillment]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1[Create GHN Waybill / Fetch Label / Cancel]
    end
    S1 --> C1 --> F1 --> S2
```

---

### UC-CS-30 – Real Estate Vertical: Favorite Properties & Viewing Appointments

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-30` – Real Estate Vertical: Favorite Properties & Viewing Appointments |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `commerce-service`, `catalog-service` (`REAL_ESTATE` listings) |
| **Trigger** | Buyer bookmarks a Real Estate property or schedules/reschedules/cancels an on-site viewing appointment. |
| **Description** | Supports Buyer property watchlists and slot-based property viewing appointments enforcing a minimum lead time of `120 minutes` (`DEFAULT_MIN_LEAD_TIME_MINUTES = 120`) and lifecycle tracking (`PENDING`, `CONFIRMED`, `RESCHEDULED`, `CANCELLED`, `COMPLETED`). |
| **Preconditions** | `PRE-1`: Buyer is authenticated.<br>`PRE-2`: Target property is an active `REAL_ESTATE` listing. |
| **Post-conditions** | `POST-1`: Favorite saved/removed; viewing appointment booked/rescheduled/cancelled without double-booking a slot. |
| **Normal Flow** | 1. Buyer manages favorites via `GET/POST /api/v1/buyer/real-estate/favorites` and `DELETE /{propertyId}`.<br>2. Buyer fetches available viewing time slots via `GET /api/v1/buyer/real-estate/properties/{propertyId}/available-slots`.<br>3. Buyer books an appointment (`>= 120 minutes` in the future) via `POST /api/v1/buyer/real-estate/appointments` (`status = PENDING`).<br>4. Buyer views appointments (`GET /api/v1/buyer/real-estate/appointments`), reschedules (`PATCH /appointments/{id}/reschedule` → `RESCHEDULED`), or cancels (`PATCH /appointments/{id}/cancel` → `CANCELLED`). |
| **Alternative Flows** | `1-AF`: **No Available Slots** — Returns empty list prompting Buyer to pick another date. |
| **Exceptions** | `1-EF`: **Lead Time < 120 Minutes or Slot Taken** — Returns `400/409`.<br>`2-EF`: **Rescheduling Cancelled/Completed Appointment** — Returns `409 Conflict`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Core Real Estate vertical engagement. |
| **Business Rules** | `BR-1`: `DEFAULT_MIN_LEAD_TIME_MINUTES = 120` (2 hours advance notice).<br>`BR-2`: Appointment statuses: `PENDING`, `CONFIRMED`, `RESCHEDULED`, `CANCELLED`, `COMPLETED`. |
| **Other Information** | Controllers: `BuyerFavoritePropertyController`, `BuyerPropertyAppointmentController`. |
| **Assumptions** | `AS-1`: Property viewing availability slots are pre-configured per property. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Bookmark Favorite / Check Available Slots] --> B2[POST /buyer/real-estate/appointments]
        B2 --> B3[Reschedule or Cancel Appointment]
    end
    subgraph Commerce["commerce-service"]
        C1{Lead Time >= 120m & Slot Free?}
        C2[Create PENDING Appointment & Lock Slot]
        C3[Return 400/409]
    end
    B2 --> C1
    C1 -->|Yes| C2 --> B3
    C1 -->|No| C3
```

---

### UC-CS-31 – Real Estate Vertical: Property Offers, Counter-Offers, Deposits & Document Signing

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-31` – Real Estate Vertical: Property Offers, Counter-Offers, Deposits & Document Signing |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (and Counterparty Seller) |
| **Secondary Actors** | `commerce-service`, Payment/QR Verification, MinIO S3 (`nexus-product-images`) |
| **Trigger** | Buyer submits a price offer on a `REAL_ESTATE` property, negotiates counter-offers, executes a booking deposit via QR/payment order, and uploads/signs legal transaction documents. |
| **Description** | End-to-end high-value Real Estate deal pipeline: Offer negotiation (`PENDING_SELLER` → counter/respond), Property Deposit (`AWAITING_PAYMENT` → QR/payment order → payment verification), and Real Estate Transaction document management & e-signing. |
| **Preconditions** | `PRE-1`: Buyer is authenticated and targeting an active `REAL_ESTATE` listing. |
| **Post-conditions** | `POST-1`: Offers/counter-offers, verified deposits, and signed legal documents are persisted with full transaction history. |
| **Normal Flow** | 1. **Offers:** Buyer creates offer (`POST /api/v1/buyer/real-estate/offers`), lists/inspects (`GET /offers`, `/offers/{id}`), submits counter-offer (`POST /offers/{id}/counter`), or responds (`PATCH /offers/{id}/respond`).<br>2. **Deposits:** On accepted offer, Buyer creates deposit (`POST /deposits`), generates payment QR/order (`POST /deposits/{id}/generate-qr` or `/payment-order`), and verifies payment (`POST /deposits/{id}/verify-payment`).<br>3. **Transactions & Legal Docs:** Buyer lists transactions (`GET /transactions`, `/transactions/{id}`), views documents (`GET /transactions/{id}/documents`), uploads legal files (`POST /transactions/{id}/documents`), and signs documents (`POST /transactions/{id}/documents/{docId}/sign`). |
| **Alternative Flows** | `1-AF`: **Offer Rejected / Counter-Negotiated** — Parties iterate counter-offers until accepted or closed. |
| **Exceptions** | `1-EF`: **Invalid Offer State or Unverified Deposit Payment** — Returns `400/409`.<br>`2-EF`: **Unauthorized Transaction/Document Access** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — High-value Real Estate deal closing. |
| **Business Rules** | `BR-1`: Deposit payment requires verified QR/payment confirmation before advancing legal transaction milestones.<br>`BR-2`: Document signatures record timestamp and signer identity immutably. |
| **Other Information** | Controller: `BuyerRealEstateController` (`/api/v1/buyer/real-estate/offers|deposits|transactions/**`). |
| **Assumptions** | `AS-1`: Legal certificate metadata (e.g., `Sổ hồng riêng`) is captured per property record. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Create Offer / Counter-Offer] --> B2[Create Deposit & Generate QR]
        B2 --> B3[Verify Deposit Payment]
        B3 --> B4[Upload & E-Sign Transaction Documents]
    end
    subgraph Commerce["commerce-service"]
        C1[Track Offer Negotiation]
        C2[Generate QR & Verify Deposit]
        C3[Store Docs in S3 & Record Signature]
    end
    B1 --> C1 --> B2 --> C2 --> B3 --> B4 --> C3
```

---

### UC-CS-32 – Seller & Admin Revenue Analytics & Batch Product Sales Stats

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CS-32` – Seller & Admin Revenue Analytics & Batch Product Sales Stats |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller / Administrator / Storefront (Public Batch Sales Count) |
| **Secondary Actors** | `catalog-service` (Category Backfill) |
| **Trigger** | Seller or Admin opens the Revenue & Orders Analytics dashboard, Admin triggers category backfill, or Storefront loads sold counts for product cards. |
| **Description** | Aggregates GMV, order counts, revenue by category, top 5 sellers (`TOP_SELLERS_LIMIT = 5`), and 10 most recent orders (`RECENT_ORDERS_LIMIT = 10`) across 4 timeframes (`SEVEN_DAYS`, `THIRTY_DAYS`, `NINETY_DAYS`, `ONE_YEAR`), plus batch product sold-count queries (max 100 products/request). |
| **Preconditions** | `PRE-1`: Seller holds `ROLE_SELLER` (scoped to own store); Admin holds `ROLE_ADMIN` (platform-wide). |
| **Post-conditions** | `POST-1`: Aggregated analytics payload or batch sold-counts map returned. |
| **Normal Flow** | 1. Seller calls `GET /api/v1/seller/orders/analytics?timeframe=THIRTY_DAYS`.<br>2. Admin calls `GET /api/v1/admin/orders/analytics?timeframe=THIRTY_DAYS` (and may run `POST /api/v1/admin/orders/analytics/backfill-categories` to enrich legacy order items via `catalog-service`, falling back to `"Khác"`).<br>3. Storefront fetches sold counts for up to 100 product IDs via `GET /api/v1/orders/product-sales/batch?productIds=...`. |
| **Alternative Flows** | `1-AF`: **Uncategorized Legacy Item** — Grouped cleanly under `DEFAULT_CATEGORY_NAME = "Khác"`. |
| **Exceptions** | `1-EF`: **Batch > 100 Product IDs** — Rejected/capped (`MAX_BATCH_SIZE = 100`).<br>`2-EF`: **Invalid Timeframe** — Returns `400 Bad Request`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Storefront batch stats run on every catalog listing page; analytics run daily. |
| **Business Rules** | `BR-1`: `AnalyticsTimeframe` ∈ `{SEVEN_DAYS, THIRTY_DAYS, NINETY_DAYS, ONE_YEAR}`.<br>`BR-2`: `TOP_SELLERS_LIMIT = 5`, `RECENT_ORDERS_LIMIT = 10`, `MAX_BATCH_SIZE = 100`. |
| **Other Information** | Controllers: `SellerOrderController`, `AdminOrderController`, `ProductSalesStatsController`. |
| **Assumptions** | `AS-1`: Cancelled and refunded orders are excluded from realized revenue totals. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Client["Seller / Admin / Storefront"]
        U1[GET Seller/Admin Analytics]
        U2[GET /orders/product-sales/batch <= 100]
    end
    subgraph Commerce["commerce-service"]
        C1[Aggregate Revenue, Category Breakdown, Top 5 Sellers, Recent 10]
        C2[Return Sold-Count Map per ProductId]
    end
    U1 --> C1
    U2 --> C2
```
