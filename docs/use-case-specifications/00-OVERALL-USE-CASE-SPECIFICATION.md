# NEXUS E-COMMERCE & AUCTION PLATFORM — OVERALL SYSTEM USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-00-OVERALL` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Author / Revised By** | Nexus Engineering Team (Standardized per UC Specification Template) |
| **Date Revised** | `2026-11-27` |
| **Baseline Codebase** | 6 Spring Boot 3.4 / Java 21 Microservices + React 19 / Vite 8 SPA + PostgreSQL 16 + Redis 7 + MinIO S3 |
| **Supersedes** | Oct 2026 Initial Drafts (`User v1.3`, `Catalog v1.3.8`, `Commerce v1.0`, `Auction 06-Oct`, `Notification v1.0`, `Fulfillment v1.4`) |

---

## 1. Executive Summary & Specification Suite Index

This document defines the **Overall System Use Case Specification** for the **Nexus E-Commerce & Auction Platform** and serves as the master reconciliation baseline comparing the original October 2026 Use Case drafts against the **actual as-built system implementation (November 2026)**.

All specifications across this suite strictly conform to the standardized **18-field Use Case Specification Template** (`Use Case ID and Name`, `Created By`, `Date Created`, `Primary Actor`, `Secondary Actors`, `Trigger`, `Description`, `Preconditions`, `Post-conditions`, `Normal Flow`, `Alternative Flows`, `Exceptions`, `Priority`, `Frequency of Use`, `Business Rules`, `Other Information`, `Assumptions`, and swimlane `Activity Diagram`).

### Specification Suite Directory

| Doc # | File | Service / Scope | Port | DB Schema | Controllers | Use Case Range |
| :---: | :--- | :--- | :---: | :--- | :---: | :--- |
| **00** | `00-OVERALL-USE-CASE-SPECIFICATION.md` | **Overall Platform & E2E Master Flows** | Gateway `:80` | All 6 Schemas | 91 Total | `UC-OV-01` – `UC-OV-06` |
| **01** | `01-USER-SERVICE-UC-SPEC.md` | **User, Auth, Dual-Wallet, KYC, Tickets & Audit** | `:8081` | `user_svc` | 22 | `UC-US-01` – `UC-US-35` |
| **02** | `02-CATALOG-SERVICE-UC-SPEC.md` | **Catalog, Categories, Verticals, Media & AI Assistant** | `:8082` | `catalog_svc` | 17 | `UC-CAT-01` – `UC-CAT-23` |
| **03** | `03-COMMERCE-SERVICE-UC-SPEC.md` | **Cart, Checkout, VNPay/Wallet, Orders, Disputes & RE** | `:8083` | `commerce_svc` | 22 | `UC-CS-01` – `UC-CS-32` |
| **04** | `04-AUCTION-SERVICE-UC-SPEC.md` | **Live Auction, 10% Deposit, Anti-Sniping & Buy Now** | `:8084` | `auction_svc` | 6 | `UC-AUC-01` – `UC-AUC-14` |
| **05** | `05-NOTIFICATION-SERVICE-UC-SPEC.md` | **Notifications, SMTP, WebSocket & Real-Time Chat** | `:8085` | `notification_svc` | 7 | `UC-NS-01` – `UC-NS-20` |
| **06** | `06-FULFILLMENT-SERVICE-UC-SPEC.md` | **Inventory, Reservations, Audit & GHN Shipping** | `:8086` | `fulfillment_svc` | 6 | `UC-FUL-01` – `UC-FUL-19` |

---

## 2. Master Gap & Discrepancy Matrix (Oct 2026 Specs vs. Nov 2026 As-Built System)

### 2.1 System-Wide Architectural Revisions

| Area | Original Oct 2026 Spec Assumption | Actual Nov 2026 Implementation | Impact |
| :--- | :--- | :--- | :--- |
| **Inter-Service Messaging** | External Message Broker (RabbitMQ / Kafka), Broker Health Monitor (`UC-NS-04/05`) | **Transactional Outbox + Relay Worker + Internal HTTP** (`POST /api/v1/internal/events`) authenticated via `X-Internal-Token` + `inbox_event` idempotency (ADR-0001) | Updated across all 6 specs; Broker Health replaced by Spring Actuator + Retry Worker monitoring |
| **Payment Gateway** | `PAYMENT_PROVIDER = STRIPE` (credit card redirect/webhook) | **VNPay (HMAC-SHA512)** (`VNPAY` active; Strategy enum supports `VNPAY`, `PAYOS`, `MOMO`) + **Dual-Wallet (`BUYER` / `SELLER`)** in `user-service` | Revised in Commerce & User specs; added Wallet Top-up/Withdraw/Escrow UCs |
| **Currency** | USD / unitless numeric values (`100`) | **VND** (`NUMERIC(19,2)`) across Catalog, Commerce, Auction, Fulfillment, and User Wallets | Updated in all pricing, deposit, wallet, and shipping rules |
| **Email Channel** | Google Gmail API OAuth integration | **Gmail SMTP** (`smtp.gmail.com:587`, STARTTLS, Thymeleaf HTML templates) with throttling (`max-concurrent-sends=1`, `min-send-interval-ms=250`) and template-preserving retry | Revised in Notification Spec (`UC-NS-10`, `UC-NS-12`) |
| **WebSocket Auth** | Raw Bearer JWT passed directly on STOMP CONNECT | **Single-use `WsTicket`** (`POST /api/v1/notifications/ws-ticket`, Redis 60s TTL); `StompAuthChannelInterceptor` rejects raw JWT on CONNECT | Revised in Notification Spec (`UC-NS-15`) |
| **OTP Security (P0)** | Generic notification storage for all event types | Plaintext 6-digit OTPs (`REGISTRATION_OTP`, `PASSWORD_RESET`, `WITHDRAW_OTP`) are **email-only** and stripped/never stored in In-App notifications (`SENSITIVE_PAYLOAD_KEYS`) | Added security rule in User & Notification Specs |
| **Object Storage** | Generic URL strings / unspecified media storage | **MinIO / S3-compatible** with 3 segregated buckets: `nexus-product-images` (5MB, magic-byte validation), `nexus-private-cvs` (10MB PDF/DOCX), `nexus-chat-attachments` (10MB, HMAC-SHA256 tokens) | Added Media, CV, and Chat Attachment UCs |
| **Authentication & RBAC** | Username/password login, unverified registration, `USER`/`STAFF`/`MODERATOR` roles, Q1–Q21 blockers | **Email + 2-Step Email OTP Registration**, **Google/Facebook Social Login**, **RS256 JWT (30m TTL) + `/.well-known/jwks.json`**, top-level `UserRole` (`BUYER`, `SELLER`, `ADMIN`) + granular `UserPermissionCode` (`DISPUTE_ASSIGN`, `USER_PERMISSION_MANAGE`) | Resolved all Q1–Q21 blockers in User Spec |
| **Carrier Integration** | Dual active carriers (GHN + GHTK) with automatic fallback & 2PC `PrepareCancellation` | **GHN (Giao Hang Nhanh) active production adapter** (quotes, waybill, print label `A5`/`80X80`/`52X70`, cancel, webhook, 5-min poller, provinces/wards master data); GHTK fallback & Warehouse Pick/Pack tablet UI deferred to Roadmap | Reconciled in Fulfillment Spec |

### 2.2 Per-Service Discrepancy & New Feature Summary

| Service | Key Corrections Made to Existing UCs | Major Newly Added UCs (Missing from Oct Specs) |
| :--- | :--- | :--- |
| **User Service** | Email-based login; 2-step OTP registration (10m TTL, 60s cooldown, 5 attempts); 5 failed logins → 15m lock; TrustLevel `LEVEL_1..LEVEL_5` (`<50/50/70/85/95`); `BR-14` timeout penalty `-10` pts; fixed `BUYER`/`SELLER`/`ADMIN` roles | Social Login (Google/Facebook); Dual-Wallet (`BUYER`/`SELLER`) & Ledger; Wallet Top-up via VNPay; Wallet Withdrawal with Email OTP & Admin Payout Review; Internal Wallet Escrow Engine (7 actions); Seller & Store KYC + Tax Code Verification; Address Book (max 20) + Google Places Geocoding + Vietnam Admin Divisions; Saved Payment Methods (max 10); 2-Way Support Tickets; Immutable Audit/Event/Compliance Logs & `DISPUTE_ASSIGN` permissions |
| **Catalog Service** | Resolved all `[OPEN]` & "not implemented" flags; actual PostgreSQL FTS + `pg_trgm` search & autocomplete; SEO slug `/by-slug/{slug}`; M:N category visibility evaluation; internal SKU ownership/batch/stock sync | Product Variants + Outbox stock sync; Dynamic Category Attributes; STORE-to-GLOBAL Category Mapping & Admin Review Queue; Admin Product Moderation (Hide/Unhide + Audit); MinIO Media Upload/Delete (Images/Avatar/KYC); Jobs Vertical (Job Applications & Private CV Upload); Private Sales Vertical (Concierge Inquiries `PRV-INQ-*`); **AI Shopping Assistant** (Gemini 2.5 Flash + Rule Fallback + Interest Profile Sync) |
| **Commerce Service** | Replaced Stripe with VNPay + Buyer Wallet; corrected `OrderStatus` (`PENDING_PAYMENT`, `PAID`, `CONFIRMED`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `REFUNDED`) & `PaymentStatus` (`PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`); 10% auction deposit deduction; selective multi-store cart; auction shipping address update; 15m checkout/payment TTL & max 3 payment attempts | Promotions & Vouchers (Global/Store/Admin); Product Reviews & Seller Replies; Disputes & Admin Escrow Arbitration; Admin Dispute Assignment (synced to Chat); Seller GHN Shipment Creation/Label/Cancel; **Real Estate Vertical** (Favorite Properties, Viewing Slots & Appointments 120m lead time, Offers/Counter-Offers, Deposits & Document Signing); Seller/Admin Revenue Analytics & Batch Product Sales Stats |
| **Auction Service** | Corrected `AuctionStatus` (9 states) & `BidStatus` (5 states); verified Anti-Sniping = **30s window, +5m extension, max 2 extensions** (old spec said 5m window max 1); duration **60m–168h**, max **5 active/seller**; `ROLE_SELLER` can bid on other shops; Redis 3s read-cache + WebSocket `/ws/auctions`; CAS max 2 retries | **10% Mandatory Escrow Deposit** (`HELD`/`REFUNDED`/`FORFEITED`/`SETTLED`) & Smart Wallet Exposure; **Instant Buy Now** (`buyNowPrice`); **Secret Reserve Price** (`reservePrice`); Auction Q&A Inquiries (1000/2000 chars) & Inspection Certificate; Personal Bid History (`/users/me/bids`) & Settlement Detail; Seller Dashboard & Admin Stats; Internal Integrity Check & User Auction Stats |
| **Notification Service** | Replaced Broker with Outbox + `/api/v1/internal/events`; Gmail API → Gmail SMTP + Thymeleaf + throttling; raw JWT → 60s single-use `WsTicket`; OTP P0 redaction; expanded to 35 `NotificationType`s; added `GET /unread-count`, `DELETE /read`, `DELETE /{id}` (old spec disallowed deletion) | **Complete Real-Time Chat System**: Conversations (`COMMERCE`, `AUCTION`, `COMPLAINT`), Real-time Messages (`TEXT`, `IMAGE`, `ITEM_SHARE`, `SYSTEM`, 4000 chars), Private MinIO Attachments (max 6/msg, 10MB, HMAC-SHA256), Read Receipts, Participant Management, and Internal Dispute Assignment Sync |
| **Fulfillment Service** | Aligned with active GHN-only adapter; verified `/api/v1/internal/inventory/reservations` (`create`/`commit`/`release`); 30m Redis quote cache; 20kg heavy parcel threshold; 5-min status poller; clearly separated Deferred Roadmap specs (GHTK fallback, Warehouse Pick/Pack tablet, 2PC `PrepareCancellation`, Carrier Analytics) | Seller Inventory Dashboard (`IN_STOCK`/`LOW_STOCK`/`OUT_OF_STOCK`); Single & Batch Stock Adjustments (`RESTOCK`/`INFLOW`/`OUTFLOW`/`DAMAGED`); Inventory Movement Audit Logs; Public SKU Stock Lookup; GHN Provinces & Wards Master Data (24h cache); GHN Label Printing (`A5`/`80X80`/`52X70`) & Shipment Cancellation |

---

## 3. System-Wide Actors & RBAC Matrix

| Actor | Role / Auth Mechanism | Primary Capabilities |
| :--- | :--- | :--- |
| **Guest (Unauthenticated)** | No JWT (Public endpoints) | Browse/search products & categories, view live/ended public auctions & bid history, view public seller profiles & reviews, query AI Shopping Assistant (local guest session), register (2-step Email OTP), login (Email or Google/Facebook OAuth), reset password |
| **Buyer** | JWT `ROLE_BUYER` | All Guest capabilities + manage profile/addresses (Google Places)/payment methods; Buyer Wallet (top-up VNPay, withdraw via Email OTP, pay orders); Cart, Checkout, Vouchers, VNPay/Wallet orders; Request Refunds & open Disputes; Place 10% Deposits, Bid, Buy Now & ask Auction Q&A; Submit Product Reviews; Apply for Jobs (CV upload), submit Private Concierge requests, book Real Estate appointments & offers; Real-time Chat & Support Tickets; Manage Notification Preferences |
| **Seller** | JWT `ROLE_SELLER` (approved via Store KYC) | All Buyer capabilities (including bidding on **other** sellers' auctions) + manage own Store Products, Variants, Media, Store Categories & Global Mapping submissions; manage Inventory & Stock Audit Logs; Create/Update/Cancel own Auctions & answer Auction Q&A; Process Store Orders, create/print/cancel GHN Shipments; manage Store Vouchers; reply to Product Reviews; review Job Applications & Private Concierge requests; view Seller Wallet & withdraw proceeds; view Seller Sales & Auction Dashboards |
| **Administrator** | JWT `ROLE_ADMIN` | Full platform governance: manage Users, Roles & granular permissions (`DISPUTE_ASSIGN`, `USER_PERMISSION_MANAGE`); approve/reject Seller & Store KYC (with tax code verification); review Wallet Payouts; manage Global Categories, approve/reject Category Mappings & moderate (Hide/Unhide) Products; oversee/override Orders & Global Promotions; arbitrate Disputes (release escrow / refund buyer) & assign Moderators; force-cancel Auctions & view stats; manage Support Tickets; inspect immutable SHA-256 Audit Logs, Event Logs & Compliance Logs |
| **Dispute-Assigned Moderator** | JWT with `DISPUTE_ASSIGN` permission | Assigned to specific Dispute / `COMPLAINT` chat rooms via `AdminDisputeAssignmentController` + `InternalChatDisputeSyncController` to mediate between Buyer and Seller |
| **System Schedulers & Workers** | Internal Spring `@Scheduled` / Outbox Relay | Outbox Event Relay (all services); Auction Activation (`SCHEDULED → ACTIVE`), Settlement (2s poll), & 24h Payment Timeout sweep; Checkout/Payment Expiry (1m poll, 2m grace); Inventory Reservation Expiry; GHN Shipment Sync (5m poll, batch 50); `EmailRetryWorker` (10s poll, batch 10) & `ChatOutbox` Relay (3s poll, batch 50) |
| **External Systems** | HTTPS Webhooks / REST / SMTP / S3 | **VNPay** (Order Payment & Wallet Top-Up + IPN), **GHN** (Quotes, Waybills, Labels, Webhooks, Master Data), **Google OAuth / Facebook** (Social Login), **Google Places / Nominatim** (Geocoding), **Google Gemini 2.5 Flash** (AI Assistant), **Gmail SMTP** (Transactional Email), **MinIO / S3** (Object Storage) |

---

## 4. System-Wide Event Catalog (Transactional Outbox → Internal HTTP)

All cross-service domain events are persisted transactionally in each publisher's `outbox_event` table and delivered via HTTP `POST /api/v1/internal/events` with header `X-Internal-Token` to subscribing services, where they are deduplicated via `inbox_event(event_id)`.

| Event Type | Publisher | Subscribers | Business Trigger |
| :--- | :--- | :--- | :--- |
| `user.registration_otp.v1`, `user.password_reset.v1`, `user.withdraw_otp.v1` | `user-service` | `notification-service` | Send 6-digit OTP via Email ONLY (redacted from In-App notifications) |
| `user.registered.v1`, `user.password_changed.v1`, `user.profile_updated.v1` | `user-service` | `notification-service` | Welcome email, security alert, contact/profile sync |
| `store.registration_submitted.v1`, `store.approved.v1`, `store.rejected.v1` | `user-service` | `notification-service` | Notify Admin on new KYC and Seller on KYC approval/rejection |
| `wallet.topup.v1`, `reputation.penalty.v1`, `trust_level.changed.v1` | `user-service` | `notification-service` | Notify user of wallet credit, reputation deduction, or trust tier change |
| `catalog.product_variant_created.v1`, `catalog.product_variant_updated.v1`, `catalog.product_variant_deleted.v1` | `catalog-service` | `fulfillment-service` | Auto-initialize/sync SKU stock in default warehouse `WH_001` |
| `product.deleted.v1`, `product.status_changed.v1` | `catalog-service` | `auction-service`, `notification-service` | Auto-cancel/block `DRAFT`/`SCHEDULED` auctions on inactive/deleted products |
| `category.mapping_requested.v1`, `category.mapping_reviewed.v1` | `catalog-service` | `notification-service` | Notify Admin of pending mapping & Seller of mapping decision |
| `order.created.v1`, `order.paid.v1`, `order.cancelled.v1`, `order.status_changed.v1`, `order.refunded.v1` | `commerce-service` | `auction-service`, `fulfillment-service`, `notification-service`, `user-service` | Complete auction settlement, commit/release inventory, update escrow, notify Buyer/Seller/Admin |
| `auction.created.v1`, `auction.started.v1`, `auction.bid.placed.v1`, `auction.bid.outbid.v1`, `auction.extended.v1`, `auction.bought_now.v1`, `auction.settled.v1`, `auction.completed.v1`, `auction.failed.v1`, `auction.cancelled.v1`, `auction.payment.timeout.v1` | `auction-service` | `commerce-service`, `user-service`, `notification-service` | Create auction settlement order, refund/forfeit 10% deposits, apply `BR-14` (-10 reputation pts), push live notifications & emails |
| `shipment.status_changed.v1`, `shipment.delivered.v1`, `shipment.failed.v1` | `fulfillment-service` | `commerce-service`, `notification-service` | Update Order status (`SHIPPED`/`DELIVERED`), trigger escrow settlement eligibility & notify Buyer/Seller |

---

## 5. Overall System Use Case Diagram & Workflow

```mermaid
flowchart LR
    subgraph Actors["Primary Actors"]
        G["Guest"]
        B["Buyer"]
        S["Seller"]
        A["Administrator"]
        SCH["System Schedulers"]
    end

    subgraph Core["Nexus Platform Master Use Cases"]
        OV1["UC-OV-01: Onboarding, Auth & Seller KYC"]
        OV2["UC-OV-02: Catalog, Category Mapping & AI Discovery"]
        OV3["UC-OV-03: E-Commerce Checkout, Payment & GHN Fulfillment"]
        OV4["UC-OV-04: Live Auction, 10% Deposit, Buy Now & Settlement"]
        OV5["UC-OV-05: Refund, Dispute Arbitration, Chat & Support Tickets"]
        OV6["UC-OV-06: Cross-Service Notifications, Audit & Observability"]
    end

    subgraph External["External Systems"]
        VNP["VNPay Gateway"]
        GHN["GHN Logistics"]
        GOOG["Google OAuth / Places / Gemini"]
        SMTP["Gmail SMTP"]
        S3["MinIO / S3 Storage"]
    end

    G --> OV1
    G --> OV2
    B --> OV1
    B --> OV2
    B --> OV3
    B --> OV4
    B --> OV5
    S --> OV1
    S --> OV2
    S --> OV3
    S --> OV4
    S --> OV5
    A --> OV1
    A --> OV2
    A --> OV3
    A --> OV4
    A --> OV5
    A --> OV6
    SCH --> OV3
    SCH --> OV4
    SCH --> OV6

    OV1 <--> GOOG
    OV1 <--> S3
    OV2 <--> GOOG
    OV2 <--> S3
    OV3 <--> VNP
    OV3 <--> GHN
    OV4 <--> VNP
    OV5 <--> S3
    OV6 <--> SMTP
```

---

## 6. Master End-to-End Overall Use Cases

### UC-OV-01 – End-to-End User Onboarding, Authentication & Seller Store KYC Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-01` – End-to-End User Onboarding, Authentication & Seller Store KYC Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | Guest / Buyer |
| **Secondary Actors** | Administrator, `user-service`, `catalog-service` (MinIO Media), `notification-service` (Gmail SMTP), Google/Facebook OAuth |
| **Trigger** | A visitor initiates account registration, social login, or an authenticated Buyer submits a Seller/Store KYC upgrade application. |
| **Description** | Covers the complete identity lifecycle from Guest onboarding (2-step Email OTP or OAuth 2.0), RS256 JWT authentication across all 6 microservices, Buyer wallet initialization, up to Seller Store KYC document submission, tax-code verification, Admin approval, and Seller wallet provisioning. |
| **Preconditions** | `PRE-1`: User has a valid email address or Google/Facebook account.<br>`PRE-2`: For Seller KYC, the user is authenticated with `ROLE_BUYER` and holds valid business/ID documents. |
| **Post-conditions** | `POST-1`: User account is persisted in `user_svc.users` with `ROLE_BUYER` and an active `BUYER` wallet.<br>`POST-2`: Upon KYC approval, user is promoted to `ROLE_SELLER`, store profile is published, `SELLER` wallet is initialized, and approval notification is sent.<br>`POST-3`: All administrative approvals are recorded in immutable SHA-256 `audit_logs`. |
| **Normal Flow** | 1. Guest submits email, password, and full name to `POST /api/v1/auth/register` `[see 1-AF]`.<br>2. `user-service` stores pending registration in Redis (10-min TTL) and emits `user.registration_otp.v1` via Outbox.<br>3. `notification-service` sends a 6-digit OTP via Gmail SMTP (email-only; never stored in In-App notifications).<br>4. Guest verifies OTP via `POST /api/v1/auth/register/verify` `[see 2-AF]`.<br>5. `user-service` creates the `BUYER` user, initializes `BUYER` wallet & initial Reputation profile, issues RS256 Access Token (30m) + Refresh Token, and emits `user.registered.v1`.<br>6. Buyer uploads CCCD/business KYC images via `POST /api/v1/media/kyc-documents` (`catalog-service` → MinIO `nexus-product-images`, max 5MB, magic-byte validated).<br>7. Buyer submits store registration (`POST /api/v1/seller-registrations` or `/api/v1/users/store-registration`) with unique store slug and tax code.<br>8. Administrator reviews the queue, verifies tax code (`GET /api/v1/admin/seller-registrations/verify-tax/{taxCode}`), and approves (`POST .../approve` or `.../review`) `[see 3-AF]`.<br>9. `user-service` grants `ROLE_SELLER`, initializes `SELLER` wallet, records an immutable audit entry, and emits `store.approved.v1` to `notification-service`. |
| **Alternative Flows** | `1-AF`: **Social Login (Google/Facebook)** — Guest authenticates via `POST /api/v1/auth/social-login`; `user-service` verifies provider token, auto-provisions or links account, and issues RS256 JWTs.<br>`2-AF`: **Resend OTP** — Guest calls `POST /api/v1/auth/register/resend-otp` after the 60-second cooldown.<br>`3-AF`: **KYC Rejected & Resubmitted** — Admin rejects with reason; `store.rejected.v1` notifies Buyer; Buyer updates details and resubmits via `PUT /api/v1/users/store-registration/resubmit` or `PUT /api/v1/seller-registrations/{id}`. |
| **Exceptions** | `1-EF`: **Invalid/Expired OTP or Brute Force** — After 5 failed OTP attempts or 10-min expiry, registration verification fails (`400/429`).<br>`2-EF`: **Login Lockout** — 5 consecutive failed password logins lock the email in Redis for 15 minutes (`423/429`).<br>`3-EF`: **Duplicate Email / Store Slug** — System returns `409 Conflict`.<br>`4-EF`: **SMTP / Downstream Unavailable** — Outbox retains event and `EmailRetryWorker` retries asynchronously. |
| **Priority** | High |
| **Frequency of Use** | High — Entry point for all platform users and sellers. |
| **Business Rules** | `BR-1`: Registration OTP expires in 10 minutes, max 5 attempts, 60-second resend cooldown.<br>`BR-2`: Access JWT uses RS256 signed by `user-service` (TTL 1800s); downstream services validate via `/.well-known/jwks.json`.<br>`BR-3`: Plaintext OTPs must never appear in In-App notifications (`SENSITIVE_PAYLOAD_KEYS`).<br>`BR-4`: KYC document uploads retain at most 3 objects per user; superseded objects are cleaned up from MinIO.<br>`BR-5`: Every Seller approval automatically provisions a `SELLER` wallet with `0 VND` balance. |
| **Other Information** | Sub-UCs: `UC-US-01`, `UC-US-11`, `UC-US-14`, `UC-US-25`, `UC-US-30`, `UC-US-31`, `UC-CAT-20`, `UC-NS-10`. |
| **Assumptions** | `AS-1`: Redis and MinIO S3 are operational.<br>`AS-2`: Gmail SMTP credentials are configured in `notification-service`. |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer"]
        U1([Start]) --> U2[Register Email or Social Login]
        U2 --> U3[Receive 6-Digit Email OTP]
        U3 --> U4[Verify OTP & Login]
        U4 --> U5[Upload KYC Docs & Submit Store Form]
        U5 --> U6[Receive Seller Approval]
    end
    subgraph UserSvc["user-service + catalog-service"]
        S1[Store Pending Reg in Redis 10m & Emit Outbox]
        S2[Create BUYER, Wallet & Issue RS256 JWT]
        S3[Validate Magic-Bytes & Store KYC in MinIO]
        S4[Grant ROLE_SELLER, Create SELLER Wallet & Audit Log]
    end
    subgraph Admin["Administrator"]
        A1[Verify Tax Code & Inspect KYC Docs]
        A2{Approve?}
        A3[Reject with Reason]
    end
    subgraph Notif["notification-service"]
        N1[Send OTP Email via Gmail SMTP]
        N2[Send Welcome / Approval Notification]
    end

    U2 --> S1 --> N1 --> U3
    U4 --> S2 --> U5
    U5 --> S3 --> A1 --> A2
    A2 -->|Yes| S4 --> N2 --> U6
    A2 -->|No| A3 --> N2
```

---

### UC-OV-02 – End-to-End Catalog Publishing, Category Mapping & AI Discovery Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-02` – End-to-End Catalog Publishing, Category Mapping & AI Discovery Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | Seller / Buyer (or Guest) |
| **Secondary Actors** | Administrator, `catalog-service`, `fulfillment-service`, `notification-service`, MinIO S3, Google Gemini 2.5 Flash |
| **Trigger** | A Seller publishes a product (Standard, Jobs, Real Estate, or Private Sales) and maps Store categories, or a Buyer discovers items via search or AI Shopping Assistant. |
| **Description** | Orchestrates product & variant creation, MinIO media upload, automatic stock synchronization to Fulfillment (`WH_001`), STORE-to-GLOBAL category mapping review by Admin, Admin product moderation, and omnichannel product discovery (PostgreSQL FTS/`pg_trgm` search, similar/compatible recommendations, and Gemini-powered AI Shopping Assistant). |
| **Preconditions** | `PRE-1`: Seller holds an approved store with `ROLE_SELLER`.<br>`PRE-2`: At least one active `GLOBAL` category hierarchy exists (max depth 3). |
| **Post-conditions** | `POST-1`: Product, variants, and media are stored in `catalog_svc`, and initial SKU inventory is synced to `fulfillment_svc` (`WH_001`).<br>`POST-2`: Approved category mappings make store products publicly visible in global browsing & search.<br>`POST-3`: Authenticated Buyer's AI chat sessions and interest profile are persisted across devices. |
| **Normal Flow** | 1. Seller uploads up to 8 product images (`POST /api/v1/media/images`, max 5MB each, JPEG/PNG/WEBP magic-byte verified) to MinIO.<br>2. Seller creates a Store Category (`POST /api/v1/seller/categories`) linked to a target Global Category; system creates a `PENDING` mapping request and notifies Admin `[see 1-AF]`.<br>3. Admin reviews the queue (`GET /api/v1/admin/category-mappings`) and approves (`POST .../approve`), notifying Seller.<br>4. Seller creates a product (`POST /api/v1/products`) with domain type (`STANDARD`, `JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`) and adds variants (`POST /api/v1/products/{id}/variants`).<br>5. `catalog-service` emits `catalog.product_variant_created.v1` via Outbox; `fulfillment-service` consumes it and initializes SKU stock in `WH_001` (`INITIAL_STOCK`).<br>6. Buyer searches products (`GET /api/v1/search`, `/autocomplete`), views product details & similar/compatible items, OR chats with the AI Shopping Assistant (`POST /api/v1/search/ai/assistant`) `[see 2-AF]`.<br>7. AI Assistant invokes Gemini 2.5 Flash (or deterministic Rule-Engine fallback) to clarify requirements, rank matching active products, and sync the user's interest profile (`POST /api/v1/search/ai/state`). |
| **Alternative Flows** | `1-AF`: **Mapping Rejected & Resubmitted** — Admin rejects mapping; products under that Store category remain hidden (`GLOBAL_MAPPING_HIDDEN`); Seller edits & resubmits via `PATCH /api/v1/category-mappings/{storeCategoryId}`.<br>`2-AF`: **Vertical Engagement** — For `JOBS` listings, Buyer uploads a private PDF/DOCX CV (`nexus-private-cvs`, max 10MB) and submits an application; for `PRIVATE_SALES`, Buyer submits a Private Concierge inquiry (`PRV-INQ-*`).<br>`3-AF`: **Admin Moderation** — Admin hides a violating product (`POST /api/v1/admin/products/{id}/hide`), recording `ProductHideAuditAction.HIDE` and emitting status change to `auction-service`. |
| **Exceptions** | `1-EF`: **Invalid Media / Size Exceeded** — Image > 5MB or forged MIME type rejected with `400/415`.<br>`2-EF`: **Gemini Timeout / Unavailable** — After `6000ms`, AI Assistant seamlessly degrades to `FALLBACK_RULE_ENGINE` without failing the request.<br>`3-EF`: **AI Rate Limit Exceeded** — Exceeding `30 requests/minute` returns `429 Too Many Requests`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Continuous browsing, searching, and catalog updates. |
| **Business Rules** | `BR-1`: Category trees enforce a maximum depth of 3 (`DATABASE_MAX_DEPTH = 3`).<br>`BR-2`: A product is publicly visible only when `EffectiveProductVisibilityReason == VISIBLE` (active, not soft-deleted, not individually hidden, and mapped to an approved global category).<br>`BR-3`: AI Assistant limits messages to 500 characters and enforces 30 req/min rate limiting.<br>`BR-4`: Variant creation/updates automatically synchronize stock with `fulfillment-service` via Outbox. |
| **Other Information** | Sub-UCs: `UC-CAT-01`..`UC-CAT-23`, `UC-FUL-04`. |
| **Assumptions** | `AS-1`: PostgreSQL `pg_trgm` extension is enabled on `catalog_svc`.<br>`AS-2`: `GEMINI_API_KEY` is configured for AI mode; fallback works offline. |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        SE1[Upload Images & Create Store Category]
        SE2[Create Product & Variants]
    end
    subgraph Admin["Administrator"]
        AD1[Review Category Mapping Queue]
        AD2{Approve?}
    end
    subgraph Catalog["catalog-service + fulfillment-service"]
        C1[Store Media in MinIO & Queue Mapping]
        C2[Persist Product/Variants & Emit Outbox]
        F1[Sync Initial SKU Stock in WH_001]
        C3[FTS/Trigram Search or Gemini AI + Rule Fallback]
    end
    subgraph Buyer["Buyer / Guest"]
        B1[Search / Browse / Chat AI Assistant]
        B2[View Ranked Products or Engage Vertical]
    end

    SE1 --> C1 --> AD1 --> AD2
    AD2 -->|Yes| SE2 --> C2 --> F1
    AD2 -->|No| SE1
    B1 --> C3 --> B2
```

---

### UC-OV-03 – End-to-End E-Commerce Checkout, Dual Payment (VNPay / Wallet) & GHN Fulfillment Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-03` – End-to-End E-Commerce Checkout, Dual Payment (VNPay / Wallet) & GHN Fulfillment Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | Seller, `commerce-service`, `fulfillment-service`, `user-service`, `catalog-service`, `notification-service`, VNPay, GHN |
| **Trigger** | Buyer initiates checkout from selected items in their shopping cart. |
| **Description** | Covers the full standard e-commerce order lifecycle: selective multi-store cart checkout, GHN shipping quote calculation, inventory reservation in `WH_001`, voucher application, order creation, payment via VNPay (with 2-layer IPN idempotency) or Buyer Wallet, Seller confirmation, GHN waybill creation & label printing, live carrier tracking via GHN webhooks/poller, delivery completion, Seller wallet credit, and post-purchase reviews. |
| **Preconditions** | `PRE-1`: Buyer is authenticated (`ROLE_BUYER`) with at least one valid delivery address.<br>`PRE-2`: Selected cart SKUs are `ACTIVE` with sufficient available inventory in `fulfillment-service`. |
| **Post-conditions** | `POST-1`: Order transitions cleanly `PENDING_PAYMENT → PAID → CONFIRMED → PROCESSING → SHIPPED → DELIVERED`.<br>`POST-2`: Inventory transitions `RESERVED → COMMITTED` and Seller Wallet is credited upon completion.<br>`POST-3`: All state transitions emit Outbox events updating Buyer/Seller via WebSocket & Email. |
| **Normal Flow** | 1. Buyer adds items to cart (`POST /api/v1/cart/items`) and initiates selective checkout (`POST /api/v1/checkout`, 15m TTL) with optional voucher code.<br>2. `commerce-service` verifies shipping address (`user-service`), fetches SKU snapshots (`catalog-service`), and queries real-time GHN shipping rates (`POST /api/v1/checkout/{id}/shipping-options` → `fulfillment-service` → GHN, 30m Redis cache).<br>3. Buyer confirms shipping option (`POST /api/v1/checkout/{id}/confirm-shipping`) and places order (`POST /api/v1/orders`).<br>4. `commerce-service` reserves stock via `POST /api/v1/internal/inventory/reservations` (`WH_001`) and creates order in `PENDING_PAYMENT`.<br>5. Buyer initiates payment via **VNPay** (`POST /api/v1/payments`, 15m TTL, max 3 attempts) `[see 1-AF]` and completes payment on VNPay sandbox/gateway.<br>6. VNPay calls `GET/POST /api/v1/payments/vnpay/ipn` (and redirects Return URL); `commerce-service` validates HMAC-SHA512, acquires 30s Redis lock + PostgreSQL idempotency check, marks payment `SUCCEEDED` and order `PAID`, commits inventory (`POST .../reservations/{id}/commit`), and emits `order.paid.v1`.<br>7. Seller reviews paid order (`GET /api/v1/seller/orders`), confirms it (`PATCH .../status`), and creates a GHN shipment (`POST /api/v1/seller/orders/{orderId}/shipment` → `fulfillment-service` → GHN) + prints label (`A5`/`80X80`/`52X70`).<br>8. GHN sends webhook callbacks (`POST /api/v1/public/shipping/ghn/webhook`) and background poller syncs every 5 min; `fulfillment-service` updates `commerce-service` (`POST /api/v1/internal/orders/{orderId}/shipment-status`) transitioning order to `SHIPPED` then `DELIVERED`.<br>9. Buyer tracks delivery (`GET /api/v1/orders/{orderId}/tracking`), receives goods, submits Product Review (`POST /api/v1/reviews`) and Partner Rating (`POST /api/v1/users/reputation/rate`); Seller Wallet is credited (`CREDIT_SELLER`). |
| **Alternative Flows** | `1-AF`: **Pay via Buyer Wallet** — Buyer calls `POST /api/v1/orders/{orderId}/pay-wallet`; `commerce-service` invokes `user-service` internal escrow (`DEBIT_BUYER`), immediately transitioning order to `PAID` and committing inventory.<br>`2-AF`: **Buyer Cancels Before Shipping** — Buyer cancels (`PATCH /api/v1/orders/{orderId}/cancel`); system releases inventory reservation, cancels unpicked GHN waybill if any, and refunds paid amount to Buyer Wallet (`REFUND_BUYER`). |
| **Exceptions** | `1-EF`: **Insufficient Inventory** — Reservation fails (`409 Conflict`); checkout aborts without creating order.<br>`2-EF`: **Payment Timeout (15m + 2m grace)** — Expiry scheduler marks payment `EXPIRED`, cancels order `CANCELLED`, and releases inventory reservation.<br>`3-EF`: **Invalid VNPay Signature** — IPN returns error code and leaves order unchanged.<br>`4-EF`: **GHN API Unavailable** — Shipment creation retries once (`retry-limit: 1`) then returns `502/503` for Seller retry. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core revenue-generating flow of the platform. |
| **Business Rules** | `BR-1`: Checkout session and VNPay payment link each expire after 15 minutes; max 3 payment attempts per order.<br>`BR-2`: VNPay IPN processing enforces 2-layer idempotency (Redis distributed lock 30s + PostgreSQL unique transaction reference).<br>`BR-3`: Parcels >= 20,000g use GHN heavy service; default parcel dimensions are 500g, 20×15×10 cm.<br>`BR-4`: All monetary values are calculated in VND (`NUMERIC(19,2)`). |
| **Other Information** | Sub-UCs: `UC-CS-01`..`UC-CS-19`, `UC-CS-25`, `UC-CS-26`, `UC-CS-29`, `UC-FUL-01`..`UC-FUL-08`, `UC-FUL-19`, `UC-US-29`. |
| **Assumptions** | `AS-1`: GHN master data (provinces/wards) is synced and cached (24h TTL).<br>`AS-2`: VNPay credentials (`TMN_CODE`, `HASH_SECRET`) are configured. |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Select Cart Items & Checkout]
        B2[Confirm GHN Shipping & Place Order]
        B3[Pay via VNPay or Buyer Wallet]
        B4[Track Shipment & Review Product]
    end
    subgraph Commerce["commerce-service + user-service"]
        C1[Create Checkout 15m & Fetch GHN Quotes]
        C2[Create Order PENDING_PAYMENT]
        C3[Verify VNPay IPN / Debit Wallet -> PAID]
        C4[Update SHIPPED/DELIVERED & Credit Seller Wallet]
    end
    subgraph Fulfillment["fulfillment-service + GHN"]
        F1[Reserve Stock WH_001]
        F2[Commit Reservation]
        F3[Create GHN Waybill & Webhook/5m Sync]
    end
    subgraph Seller["Seller"]
        S1[Confirm Order, Create Waybill & Print Label]
    end

    B1 --> C1 --> B2 --> F1 --> C2 --> B3 --> C3 --> F2 --> S1 --> F3 --> C4 --> B4
```

---

### UC-OV-04 – End-to-End Live Auction, 10% Escrow Deposit, Buy Now & Settlement Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-04` – End-to-End Live Auction, 10% Escrow Deposit, Buy Now & Settlement Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | Seller / Buyer (Bidder) |
| **Secondary Actors** | Administrator, `auction-service`, `catalog-service`, `user-service` (Wallet Escrow & Reputation), `commerce-service`, `notification-service` |
| **Trigger** | Seller schedules an auction for a verified catalog SKU, Buyers place bids or Buy Now, and the scheduler settles the auction upon end time. |
| **Description** | Orchestrates the complete live auction flow: SKU ownership verification & product snapshot, scheduled activation, real-time bidding with automatic 10% Buyer Wallet deposit hold (`HOLD_BUYER`), CAS optimistic concurrency & Anti-Sniping (30s window / +5m / max 2 extensions), Redis 3s read-cache + WebSocket `/ws/auctions` push, Reserve Price & Buy Now evaluation, automatic auction settlement order creation, losing deposit refunds, remaining 90% payment (VNPay/Wallet), or 24-hour payment timeout forfeiture & reputation penalty (`BR-14`: -10 pts). |
| **Preconditions** | `PRE-1`: Seller holds `ROLE_SELLER`, owns the target `ACTIVE` SKU, and has fewer than 5 active auctions (`MAX_ACTIVE_AUCTIONS_PER_SELLER = 5`).<br>`PRE-2`: Bidder is authenticated (`ROLE_BUYER` or `ROLE_SELLER` of a *different* shop) and has sufficient `BUYER` wallet balance to cover the 10% starting-price deposit. |
| **Post-conditions** | `POST-1`: Winning auction settles into a `commerce-service` order with 10% deposit automatically deducted from payable gateway/wallet total (`totalAmount - heldDeposit`).<br>`POST-2`: All non-winning bidders receive immediate 10% deposit release (`RELEASE_HOLD`).<br>`POST-3`: If winner defaults past 24 hours, auction becomes `UNPAID`, deposit is forfeited to Seller, and winner receives `-10` reputation penalty. |
| **Normal Flow** | 1. Seller creates an auction (`POST /api/v1/seller/auctions`) specifying SKU, starting price, bid increment, optional `reservePrice`, optional `buyNowPrice`, start/end times (duration `60m`–`168h`), and optional inspection certificate.<br>2. `auction-service` verifies SKU ownership & captures immutable product snapshot from `catalog-service`, calculates mandatory 10% deposit (`startingPrice * 0.10`), and saves as `SCHEDULED`.<br>3. At `startTime`, scheduler activates auction (`SCHEDULED → ACTIVE`), broadcasts WebSocket update on `/ws/auctions`, and emits `auction.started.v1`.<br>4. Bidders inspect live auction room (`GET /api/v1/auctions/{id}`, Redis 3s cache) and optionally ask Seller Q&A (`POST /api/v1/auctions/{id}/inquiries`).<br>5. Bidder submits bid (`POST /api/v1/auctions/{id}/bids` with idempotency key) `[see 1-AF]`.<br>6. On bidder's first bid (or explicit `POST /api/v1/auctions/{id}/deposits`), `auction-service` calls `user-service` (`HOLD_BUYER`) to hold the 10% deposit (`AuctionDepositStatus.HELD`).<br>7. `PlaceBidService` executes CAS update (`MAX_CAS_RETRIES = 2`), marks previous leader `OUTBID`, updates leader `WINNING`, checks Anti-Sniping (if `<= 30s` remaining and `extensionCount < 2`, extends `endTime` by `+5m` and emits `auction.extended.v1`), pushes WebSocket `/ws/auctions`, and emits `auction.bid.outbid.v1`.<br>8. When `endTime` elapses (2s settlement scheduler), `auction-service` checks `highestBid >= reservePrice` `[see 2-AF]`, transitions to `SETTLED`, refunds all losing deposits (`RELEASE_HOLD`), and emits `auction.settled.v1`.<br>9. `commerce-service` consumes `auction.settled.v1` (or winner invokes `POST /api/v1/orders/auction-settlement`) to create the order; winner updates shipping address (`PATCH /api/v1/orders/{id}/shipping-address`) and pays remaining balance (`winningPrice - heldDeposit + shippingFee`) via VNPay or Wallet within 24 hours.<br>10. Upon `order.paid.v1`, `auction-service` settles the held 10% deposit (`SETTLE_HOLD`) and transitions auction to `COMPLETED`. |
| **Alternative Flows** | `1-AF`: **Instant Buy Now** — Bidder submits `amount >= buyNowPrice`; `auction-service` immediately ends & settles auction (`auction.bought_now.v1`), refunds losing bidders, and triggers Step 9.<br>`2-AF`: **Reserve Price Not Met or Zero Bids** — Auction transitions to `FAILED`, emits `auction.failed.v1`, and releases all held deposits (`RELEASE_HOLD`).<br>`3-AF`: **24-Hour Payment Timeout** — Winner fails to pay within `DEFAULT_PAYMENT_DEADLINE = 24h`; scheduler marks auction `UNPAID`, forfeits 10% deposit to Seller, emits `auction.payment.timeout.v1`; `commerce-service` cancels order and `user-service` applies `BR-14` (`-10` reputation points).<br>`4-AF`: **Seller Cancel / Admin Force-Cancel** — Seller cancels before bids or Admin force-cancels any active auction; all held deposits are refunded (`RELEASE_HOLD`). |
| **Exceptions** | `1-EF`: **Self-Bidding Blocked** — Seller attempting to bid on their own auction (`sellerId == bidderId`) is rejected with `403 Forbidden`.<br>`2-EF`: **Insufficient Wallet Deposit** — `HOLD_BUYER` fails (`402/400`); bid is rejected.<br>`3-EF`: **Concurrent Bid Conflict** — After `MAX_CAS_RETRIES = 2`, returns `409 Conflict` prompting client to refresh current price.<br>`4-EF`: **Product Deleted/Deactivated** — `catalog-service` event auto-cancels non-active auctions to preserve catalog integrity. |
| **Priority** | High |
| **Frequency of Use** | High — Core differentiator of the Nexus platform. |
| **Business Rules** | `BR-1`: Duration must be between 60 minutes and 168 hours; max 5 active auctions per seller.<br>`BR-2`: Mandatory deposit = `10%` of starting price (`MANDATORY_DEPOSIT_RATE = 0.10`), held in Buyer Wallet.<br>`BR-3`: Anti-Sniping triggers within the final **30 seconds**, extending `endTime` by **+5 minutes**, up to a maximum of **2 extensions**.<br>`BR-4`: Winner payment deadline is **24 hours**; default forfeits deposit to Seller and deducts **10 reputation points**.<br>`BR-5`: `ROLE_SELLER` may bid on other shops' auctions, never their own. |
| **Other Information** | Sub-UCs: `UC-AUC-01`..`UC-AUC-14`, `UC-CS-09`, `UC-CS-10`, `UC-CS-12`, `UC-CS-17`, `UC-US-19`, `UC-US-29`. |
| **Assumptions** | `AS-1`: `auction-service` clock is synchronized via NTP across instances.<br>`AS-2`: Redis is available for 3-second room read-cache (with automatic DB fallback + 3s failure backoff). |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[Create Auction SKU + Prices + Window]
    end
    subgraph AuctionSvc["auction-service"]
        A1[Verify SKU Snapshot & Calc 10% Deposit]
        A2[Activate SCHEDULED -> ACTIVE & WS Push]
        A3[CAS Bid + Anti-Sniping 30s/+5m max 2]
        A4{End Time / Buy Now}
        A5{Reserve Met?}
        A6[SETTLED: Refund Losers & Emit Settled]
        A7[FAILED: Refund All Deposits]
        A8[24h Timeout -> UNPAID & Forfeit Deposit]
    end
    subgraph Bidder["Buyer / Cross-Shop Seller"]
        B1[Place Bid or Buy Now]
        B2[Pay Remaining Balance within 24h]
    end
    subgraph Downstream["user-service + commerce-service"]
        D1[HOLD_BUYER 10% Wallet Deposit]
        D2[Create Settlement Order & Deduct 10%]
        D3[SETTLE_HOLD -> Auction COMPLETED]
        D4[Forfeit to Seller & Apply BR-14 -10 Pts]
    end

    S1 --> A1 --> A2 --> B1 --> D1 --> A3 --> A4 --> A5
    A5 -->|Yes| A6 --> D2 --> B2
    A5 -->|No| A7
    B2 -->|Paid <= 24h| D3
    B2 -->|Timeout > 24h| A8 --> D4
```

---

### UC-OV-05 – End-to-End Post-Sale Refund, Dispute Arbitration, Real-Time Chat & Support Ticket Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-05` – End-to-End Post-Sale Refund, Dispute Arbitration, Real-Time Chat & Support Ticket Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | Seller, Administrator, Dispute-Assigned Moderator, `commerce-service`, `notification-service` (Chat), `user-service` (Escrow & Support Tickets), MinIO (`nexus-chat-attachments`) |
| **Trigger** | Buyer requests a refund on an order, opens a real-time chat with a Seller/Moderator, or submits a Support Ticket. |
| **Description** | Coordinates post-sale conflict resolution across three integrated subsystems: (1) Commerce Disputes & Escrow Arbitration, (2) Real-Time `COMPLAINT` Chat Rooms with authenticated evidence attachments and dynamic Moderator syncing, and (3) 2-Way Customer Support Tickets in `user-service`. |
| **Preconditions** | `PRE-1`: Buyer has a paid/shipped/delivered order in `commerce-service` (for disputes) or an active account (for chat/support tickets).<br>`PRE-2`: Admin or Moderator with `DISPUTE_ASSIGN` permission is available for arbitration. |
| **Post-conditions** | `POST-1`: Dispute is created and linked to a `COMPLAINT` real-time chat conversation.<br>`POST-2`: Upon Admin arbitration, escrow funds are deterministically refunded to Buyer (`REFUND_BUYER`) or released to Seller (`CREDIT_SELLER`), and order status updates (`REFUNDED` or finalized).<br>`POST-3`: Support tickets and chat transcripts remain audited for compliance. |
| **Normal Flow** | 1. Buyer submits a refund request on an eligible order (`POST /api/v1/orders/{orderId}/refund`) with reason and evidence.<br>2. `commerce-service` creates a Dispute record and pauses Seller escrow release.<br>3. Admin views open disputes (`GET /api/v1/admin/disputes`) and assigns an Admin/Moderator (`POST /api/v1/admin/disputes/{identifier}/assignments`) `[see 1-AF]`.<br>4. `commerce-service` calls `notification-service` (`POST /api/v1/internal/chat/disputes/{code}/assignments/sync`) to synchronize active Moderator participants into the dispute's `COMPLAINT` chat conversation.<br>5. Buyer, Seller, and assigned Moderator exchange real-time messages (`POST /api/v1/chat/conversations/{id}/messages`) and private image evidence (`POST .../attachments` → MinIO `nexus-chat-attachments`, max 6 files, 10MB, HMAC-SHA256 tokens), delivered instantaneously over WebSocket `/user/queue/chat.messages`.<br>6. Admin issues an arbitration decision (`POST /api/v1/admin/disputes` — Refund Buyer or Release Escrow to Seller).<br>7. `commerce-service` invokes `user-service` internal escrow (`REFUND_BUYER` or `CREDIT_SELLER`), updates order status, logs audit trail, and emits notification events.<br>8. For general platform inquiries, any user creates a Support Ticket (`POST /api/v1/tickets`), exchanges 2-way replies (`POST /api/v1/tickets/{id}/reply`), and Admin tracks/assigns/closes it (`/api/v1/admin/tickets`). |
| **Alternative Flows** | `1-AF`: **Revoke Moderator Assignment** — Admin revokes assignment (`DELETE /api/v1/admin/disputes/{id}/assignments/{assignmentId}`); sync removes/deactivates Moderator access in the `COMPLAINT` chat room.<br>`2-AF`: **Pre-Sale Commerce/Auction Chat** — Buyer opens a `COMMERCE` or `AUCTION` chat directly with Seller (`POST /api/v1/chat/conversations`) and shares product/auction cards (`ITEM_SHARE`). |
| **Exceptions** | `1-EF`: **Unauthorized Chat Attachment Access** — Non-participant attempting to download an attachment (`GET .../attachments/{id}/download`) receives `403 Forbidden`.<br>`2-EF`: **Invalid File Type / Public Bucket Guard** — Non-JPEG/PNG/WEBP file or file > 10MB rejected; `ChatStorageProperties` strictly forbids storing chat attachments in `nexus-product-images`.<br>`3-EF`: **Missing `DISPUTE_ASSIGN` Permission** — Non-privileged admin attempting assignment receives `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Critical for marketplace trust and escrow safety. |
| **Business Rules** | `BR-1`: Chat messages allow up to 4,000 characters and 6 image attachments (max 10MB each; JPEG/PNG/WEBP).<br>`BR-2`: Chat attachment upload tokens use HMAC-SHA256 with 1,800-second TTL and private bucket `nexus-chat-attachments`.<br>`BR-3`: Only users holding `ROLE_ADMIN` with `DISPUTE_ASSIGN` permission (or system bootstrap admin) can assign/revoke dispute moderators.<br>`BR-4`: Every escrow arbitration action is idempotent and recorded in `wallet_transactions` & `audit_logs`. |
| **Other Information** | Sub-UCs: `UC-CS-14`, `UC-CS-27`, `UC-CS-28`, `UC-NS-17`..`UC-NS-20`, `UC-US-29`, `UC-US-34`, `UC-US-35`. |
| **Assumptions** | `AS-1`: Private S3 bucket `nexus-chat-attachments` is provisioned separately from public product media.<br>`AS-2`: Internal token authentication is configured between `commerce-service` and `notification-service`. |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Request Refund / Open Ticket]
        B2[Send Messages & Evidence Images in Chat]
    end
    subgraph Commerce["commerce-service"]
        C1[Create Dispute & Hold Escrow]
        C2[Assign Moderator & Sync Chat]
        C3[Execute Arbitration Decision]
    end
    subgraph Chat["notification-service (Chat)"]
        CH1[Sync COMPLAINT Room Participants]
        CH2[Validate HMAC/Private S3 & Push STOMP]
    end
    subgraph Admin["Admin / Moderator"]
        A1[Review Dispute & Mediate in Chat]
        A2{Decision}
    end
    subgraph UserSvc["user-service"]
        U1[REFUND_BUYER or CREDIT_SELLER + Audit Log]
    end

    B1 --> C1 --> A1 --> C2 --> CH1 --> B2 --> CH2 --> A1 --> A2
    A2 -->|Refund / Release| C3 --> U1
```

---

### UC-OV-06 – End-to-End Cross-Service Event Notification, Immutable Audit & Observability Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-OV-06` – End-to-End Cross-Service Event Notification, Immutable Audit & Observability Lifecycle |
| **Created By** | Nexus Architecture Team |
| **Date Created** | 2026-11-27 (As-Built Baseline v2.0) |
| **Primary Actor** | System (Outbox Relay / Workers) / Administrator |
| **Secondary Actors** | Buyer, Seller, All 6 Microservices, `notification-service`, `user-service`, Gmail SMTP, Prometheus / Grafana |
| **Trigger** | Any state-changing domain action commits to a service database and inserts an `outbox_event` row, or an Administrator audits platform logs/metrics. |
| **Description** | Guarantees reliable at-least-once cross-service event delivery, multi-channel notification dispatch (In-App STOMP WebSocket via 60s single-use `WsTicket` and throttled Gmail SMTP HTML emails), automatic retry with template preservation, OTP privacy enforcement, immutable SHA-256 admin audit logging, and real-time Prometheus/Grafana observability. |
| **Preconditions** | `PRE-1`: Source microservice transaction commits both domain entity state and `outbox_event` atomically.<br>`PRE-2`: `X-Internal-Token` matches across all services. |
| **Post-conditions** | `POST-1`: Event is ingested idempotently via `inbox_event`, routed per user `NotificationPreference` (respecting mandatory types), and delivered via WebSocket and/or Gmail SMTP.<br>`POST-2`: Sensitive admin/compliance actions are chained in `user_svc.audit_logs` and queryable via `/api/v1/admin/audit-logs` and `/event-logs`. |
| **Normal Flow** | 1. Originating service commits business transaction + `outbox_event` row.<br>2. Outbox Relay Worker polls pending rows and POSTs event payload to subscriber `POST /api/v1/internal/events` with `X-Internal-Token`.<br>3. `notification-service` validates token, deduplicates via `inbox_event(event_id)`, scrubs `SENSITIVE_PAYLOAD_KEYS` from non-email records, and evaluates user preferences (`MANDATORY_TYPES` cannot be opted out).<br>4. For **In-App** notifications (excluding OTP types), `notification-service` persists notification and pushes to `/user/queue/notifications` (or `/topic/admin/notifications`) over authenticated STOMP sessions established via `POST /api/v1/notifications/ws-ticket` (60s single-use Redis ticket).<br>5. For **Email** notifications, `notification-service` renders Thymeleaf HTML template and dispatches via Gmail SMTP (`smtp.gmail.com:587`, STARTTLS) honoring rate limiter (`max-concurrent-sends=1`, `min-send-interval-ms=250`) `[see 1-AF]`.<br>6. Administrator monitors platform health via `/actuator/health`, Prometheus/Grafana dashboards, and inspects immutable records via `GET /api/v1/admin/audit-logs`, `GET /api/v1/admin/event-logs`, `GET /api/v1/admin/users/{id}/activity-trail`, and `/compliance-logs`. |
| **Alternative Flows** | `1-AF`: **Transient SMTP Failure** — Failed email delivery is marked `FAILED` with template metadata preserved; `EmailRetryWorker` polls every 10 seconds (batch 10) to retry delivery without losing HTML formatting.<br>`2-AF`: **Offline User Sync** — When a user reconnects to the SPA, the frontend fetches missed notifications via `GET /api/v1/notifications` and `GET /api/v1/notifications/unread-count`. |
| **Exceptions** | `1-EF`: **Invalid Internal Token** — `InternalTokenAuthenticationFilter` rejects unauthorized internal calls with `401/403`.<br>`2-EF`: **Duplicate Event Delivery** — Unique constraint on `inbox_event.event_id` safely absorbs duplicates (`200 OK` no-op).<br>`3-EF`: **Raw JWT on WebSocket CONNECT** — `StompAuthChannelInterceptor` immediately rejects the frame, forcing `WsTicket` exchange. |
| **Priority** | High |
| **Frequency of Use** | Very High — Runs continuously on every platform state change. |
| **Business Rules** | `BR-1`: Mandatory notification types (`ORDER_CREATED`, `ORDER_PAID`, `ORDER_CANCELLED`, `PASSWORD_RESET`, `PASSWORD_CHANGED`) always deliver regardless of user opt-out.<br>`BR-2`: OTP events (`REGISTRATION_OTP`, `PASSWORD_RESET`, `WITHDRAW_OTP`) are sent via Email ONLY and never persisted in In-App notification feeds.<br>`BR-3`: WebSocket tickets expire in 60 seconds and are single-use (`DELETE` on consume).<br>`BR-4`: Chat outbox retries up to 10 times with 30-second lease duration (`poll-delay-ms=3000`, `batch-size=50`). |
| **Other Information** | Sub-UCs: `UC-NS-01`..`UC-NS-16`, `UC-US-35`. |
| **Assumptions** | `AS-1`: All 6 services expose `/actuator/health` and `/actuator/prometheus`.<br>`AS-2`: PostgreSQL transaction isolation guarantees atomic entity + outbox writes. |
| **Activity Diagram** | See Mermaid swimlane diagram below. |

```mermaid
flowchart TD
    subgraph Origin["Originating Microservice"]
        O1[Commit Domain TX + outbox_event]
        O2[Outbox Relay POST /internal/events]
    end
    subgraph Notif["notification-service"]
        N1[Verify X-Internal-Token & Deduplicate inbox_event]
        N2[Check Preferences & Redact OTP Keys]
        N3{Channel?}
        N4[Persist & Push STOMP via WsTicket Session]
        N5[Render Thymeleaf & Send Gmail SMTP Throttled]
        N6[EmailRetryWorker 10s Poll on Failure]
    end
    subgraph Admin["Administrator / Observability"]
        A1[Inspect Audit/Event/Compliance Logs & Grafana]
    end

    O1 --> O2 --> N1 --> N2 --> N3
    N3 -->|IN_APP non-OTP| N4
    N3 -->|EMAIL| N5
    N5 -->|Transient Fail| N6 --> N5
    N1 -.-> A1
```
