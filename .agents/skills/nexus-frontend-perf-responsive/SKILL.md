---
name: nexus-frontend-perf-responsive
description: >
  Flexible, modular frontend performance, bundle splitting, image optimization, and adaptive
  mobile-first responsiveness execution skill tailored for Nexus E-Commerce & Auction (React 19 +
  Vite 8 + Tailwind CSS v4 + Material Symbols + custom RBAC SPA router). Supports scoped hotfixes,
  role-scoped passes, domain-adaptive layouts, and full-repo passes across Buyer/Guest, Seller,
  and Admin contexts.
---

# Nexus Frontend Performance & Responsive Execution Skill

Adaptive execution playbook for `frontend/` in **Nexus E-Commerce & Auction**. Designed to flex across task scope (single screen vs role pass vs full repo), role transitions (`Guest` / `Buyer` / `Seller` <-> `Buyer` workspace / `Admin`), domain archetypes (Retail Buy-Now, Live Auctions, Real Estate, Jobs, Escrow Orders, Governance Tables), and viewports (`360px` phone to `1440px+` desktop).

---

## 0. Nexus Stack Reality & Verified Baseline

### Actual Stack (Never Assume Generic Templates)
- **Framework & Build:** React 19 (`JSX`, no TypeScript), Vite 8 (`@tailwindcss/vite`, Tailwind CSS v4).
- **Routing & RBAC:** Custom route matcher in `src/App.jsx` (`lazy` / `lazyNamed` + `<Suspense fallback={<PageFallback />}>`) guarded by `checkRouteAccess()`, `getRouteRequirement()`, `getWorkspaceMode()`, and `setWorkspaceMode()` in `src/utils/auth.js` (**no `react-router-dom`**).
- **Icons & UI:** `src/components/common/Icon.jsx` wrapping Google Material Symbols Outlined + `src/components/ui/` primitives (`badge`, `button`, `card`, `cn`, `date-time-picker`, `dialog`, `input`, `liquid-weather-glass`, `pagination-bar`, `select`, `separator`, `tabs`) (**no `lucide-react`**).
- **Heavy Runtime Deps:** `motion` (`^14.14.0`), `@stomp/stompjs` (`^7.5.0`), `react-hook-form` (`^7.91.0`).
- **Typography & Tokens:** `Nimbus Sans` (`src/index.css`), `Inter` / `Plus Jakarta Sans` / `JetBrains Mono` (`index.html`), `#FDFBF7` / `#FAF9F5` canvas, `#E46E2E` accent.

### Verified Baseline Bottlenecks
1. **Entry Bundle Bloat (`vite.config.js` has no `manualChunks`):** `dist/assets/index-*.js` is **710.6 KB**; `src/App.jsx` eagerly imports `ChatWidget` (`@stomp/stompjs`) + `ChatContext`, and `src/main.jsx` eagerly mounts `NotificationProvider` + `NotificationToast` even for unauthenticated Guests.
2. **Fat Route Chunks:** `ProductDetailPage-*.js` (**210.56 KB**), `UserProfilePage-*.js` (**128.7 KB**), `SellerCreateProductPage-*.js` (**107.38 KB**), `CheckoutPage-*.js` (**96.69 KB**), `LiveAuctionRoomPage-*.js` (**61.4 KB**), `AdminOrderManagementPage-*.js` (**60.98 KB**), `CreateAuctionModal-*.js` (**57.33 KB**), `HomePage-*.js` (**55.53 KB**).
3. **Unoptimized Images:** Only **1 / 110** `<img>` tags in `src/**/*.jsx` (excluding tests) specifies `loading=`. No shared `<OptimizedImage />` component exists yet.
4. **Desktop-Fixed Tables & Headers:** **34 `<table>` elements** across Buyer/Seller/Admin (including `AuditLogTable` with `min-w-[1100px]`, `AdminAuctionTable` with `min-w-[140px..280px]` columns, `CategoryTreeTable` with `min-w-[340px]`). `AdminHeader.jsx` already uses an `lg:hidden` drawer (`isMobileMenuOpen`), whereas `SellerHeader.jsx` (line 429) uses an `overflow-x-auto` strip.

---

## 1. Flexible Execution Modes (Select by User Prompt Scope)

Do **not** force a rigid 5-phase full-repo rewrite when the user only wants to fix one screen, one role, or one bottleneck. Pick the narrowest matching mode:

| Mode | When to Trigger | What to Execute | Verification Scope |
| :--- | :--- | :--- | :--- |
| **Mode A: Single-Screen / Component Hotfix** | User names a specific URL, page, modal, or table (e.g., `/auctions`, `ProductDetailPage`, `AuditLogTable`). | Apply only that screen's row from Section 4 + create/reuse `<OptimizedImage />` or responsive wrapper needed for that screen. | **Fast Scoped Gate** (targeted Vitest file + `npm run lint`). |
| **Mode B: Role-Scoped Pass** | User targets `BUYER/GUEST`, `SELLER`, or `ADMIN` surfaces. | Apply Section 3 Shared Foundation prerequisites (only if untouched) + every screen row in that role's matrix. | **Role Gate** (role's Vitest specs + `npm run lint` + `npm run build` delta check). |
| **Mode C: Horizontal Concern Pass** | User targets one cross-cutting dimension: *Bundle-Only*, *Image/LCP-Only*, *Mobile-Table/Overflow-Only*, or *Realtime-Only*. | Execute strictly the matching pattern across Section 2 & 3 without rewriting unrelated layout/business logic. | **Scoped + Build Gate** (`npm run lint` + relevant unit tests + `npm run build` if bundle/config changed). |
| **Mode D: Domain & Workspace Context Adaptive** | Changes affect multi-archetype routes or role-switching behavior (`/products/:slug`, `/support/tickets/:id`, `SELLER <-> BUYER` toggle). | Enforce clean dynamic `lazy()` branching per context so Buyer, Real Estate, Job, Seller Preview, and Admin triage paths never bundle-bleed or misrender. | **Cross-Context Test Gate** (test all branches of the adaptive route + `npm run lint`). |
| **Mode E: Full End-to-End Pipeline** | Full frontend optimization across the whole app. | Section 3 Shared Foundation -> Section 4 Guest/Buyer -> Seller -> Admin -> Section 6 Full Release Gate. | **Full Release Gate** (`npm run lint`, full `npx vitest run`, `npm run build`). |

---

## 2. Adaptive UI & Performance Decision Matrix

Use these context-driven rules instead of rigid hardcoded breakpoints or one-size-fits-all lazy loading.

### 2.1 Four-Tier Code-Splitting & Intent Prefetch Strategy

| Tier | Mechanism | When to Use in Nexus | Examples |
| :--- | :--- | :--- | :--- |
| **1. Route Lazy** | `lazy()` / `lazyNamed()` in `src/App.jsx` | Every route page component; keep route matching & RBAC guards synchronous. | All pages in `pages/{home,catalog,auction,cart,checkout,orders,seller,admin,...}`. |
| **2. Context-Branch Lazy** | `lazy()` inside a multi-mode page/shell | Page serves distinct domain archetypes or authenticated-only widgets. | `RealEstateDetailView`, `JobDetailView`, `SellerProductDetailView`, `ProductTabs`, profile tabs, auth-only `ChatWidget`. |
| **3. Viewport Lazy (`IntersectionObserver`)** | Mount below-the-fold heavy sections when approaching viewport (`rootMargin: '200px'`) | Landing/catalog sections far below the initial mobile/desktop fold that also trigger API calls. | `HomeLiveAuctionsSection`, `HomeTrendingProductsSection`, `HomePersonalizedFeedSection`, review lists, `CatalogFooter`. |
| **4. Intent Prefetch (`onMouseEnter` / `onFocus`)** | Trigger `import('./Chunk')` on hover/focus before click | Heavy modals, drawers, and high-frequency transitions where click-to-open must feel instant. | `CreateAuctionModal`, `ManageVariantsModal`, `ProductReviewsDetailModal`, `LiveBidStreamModal`, `OrderDetailDrawer`, `CheckoutPage`. |

### 2.2 Adaptive `<OptimizedImage />` Profiles by Domain Context

Implement `src/components/common/OptimizedImage.jsx` cleanly so callers pass semantic intent (`profile` or `priority` + `aspectRatio`) rather than duplicating `<img loading=... decoding=...>` flags:

| Context Profile | `priority` | Attributes Applied | Container Sizing / Fallback | Target Surfaces |
| :--- | :--- | :--- | :--- | :--- |
| **LCP Hero / Primary Lot** | `true` | `loading="eager"`, `fetchPriority="high"`, `decoding="sync"` | Explicit container (`aspect-[16/9]`, `aspect-[4/3]`, or `aspect-square`) with instant solid neutral background (avoid blocking fade-in opacity on LCP). | `HomeHeroBanner` Slide 1, `ProductGallery` active primary photo, `LiveAuctionRoomPage` main lot photo. |
| **Feed / Catalog / Card Grid** | `false` | `loading="lazy"`, `decoding="async"` | Domain-matched `aspect-*` (`aspect-square` Retail, `aspect-[4/3]` Auctions/Storefront, `aspect-[16/9]` Real Estate) + `bg-[#F3EFE8] animate-pulse` until `onLoad` + clean fallback SVG/placeholder on `onError`. | `HomeHeroBanner` Slides 2+, `HomeCategoryGrid`, `ProductCard`, `StoreProductCard`, `HomePersonalizedFeedSection`, related carousels. |
| **Thumbnail / Table Row / Chat** | `false` | `loading="lazy"`, `decoding="async"` | Compact fixed square (`w-10 h-10` to `w-16 h-16`, `shrink-0 rounded-lg object-cover`) so dense rows never shift height. | Cart items, order line items, `ProductsTable`, `AdminProductTable`, `TopProductsTable`, avatars, review thumbnails. |
| **Forensic / KYC / Proof Preview** | `false` | `loading="lazy"`, `decoding="async"` | `aspect-video object-contain bg-[#FAF9F5]` inside lazy-loaded inspection modals so document text/edges are never cropped. | `DisputeDetailDrawer`, `AdminStoreApprovalsPage`, `AdminUserDetailPage`, `StoreRegisterPage`. |

### 2.3 Three-Tier Adaptive Data Display (34 `<table>` Elements)

Never use a single rigid strategy for all 34 tables. Match pattern to **user role & column density**:

| Density Tier | Role & Column Count | Mobile Behavior (`< md`, `360px-767px`) | Tablet / Desktop Behavior (`>= md`, `768px+`) | Target Tables |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: Consumer Card-Table Hybrid** | **Buyer** (`4–6 cols`) | Render stacked summary cards (`md:hidden`) showing status badge, amount (`tabular-nums`), timestamp, and primary CTA (`min-h-[44px]`). Hide raw `<table>` on small phones. | Render compact semantic table (`hidden md:block overflow-x-auto`). | `BuyerWalletPage` (lines 731, 1083), `LiveAuctionRoomPage` bid history (`line 1216`), `OrderDetailPage` item summaries. |
| **Tier 2: Operational Sticky-Column Table** | **Seller** (`6–9 cols`) | `w-full overflow-x-auto` container; pin primary identifier column or action column gracefully; hide secondary metadata via `hidden sm:table-cell` / `hidden lg:table-cell`; tap row/action to open full Drawer/Modal. | Full operational table with crisp row height, sortable headers, and inline quick-actions. | `ProductsTable`, `OrdersTable`, `InventoryTable`, `AuctionsTable`, `SellerPromotionTable`, `SellerCategoriesPage` table, `SellerWalletPage` tables, `TopProductsTable`, `ManageVariantsModal` table. |
| **Tier 3: Governance & Forensic Table + Inspector** | **Admin** (`8–12+ cols`) | Strict `w-full max-w-full overflow-x-auto` isolation so wide tables (e.g. `AuditLogTable` `min-w-[1100px]`) scroll internally without breaking page `AdminHeader`; wrap filter toolbars (`flex-wrap`, `w-full sm:w-auto sm:min-w-[240px]`). | Full multi-column audit/escrow layout + click-to-open Drawer/JSON Inspector (`AuditPayloadInspectorModal`, `EventPayloadModal`, `OrderDetailDrawer`, `DisputeDetailDrawer`). | `AuditLogTable`, `EventLogTable`, `AdminAuctionTable`, `CategoryTreeTable`, `CategoryMappingTable`, `DisputeTable`, `OrderTable`, `AdminProductTable`, `PromotionTable`, `RoleTable`, `TicketListTable`, `UserTable`, `AdminDashboard`, `AdminStoreApprovalsPage`, `AdminUserDetailPage`, `Commerce`, `Transaction`. |

### 2.4 Adaptive Modal, Drawer & Sticky Action Ergonomics
- **Small Screens (`< sm`):** Size dialogs cleanly as `w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[90dvh] flex flex-col overflow-hidden` with scrollable body (`overflow-y-auto min-h-0 flex-1`) and sticky footer action buttons (`min-h-[44px]`).
- **JSON / Hash / Long-ID Containment:** Inside inspection modals (`AuditPayloadInspectorModal`, `EventPayloadModal`, `AdminTicketDetailPage`), apply `break-all` or `overflow-x-auto` on `<pre>` / UUID spans so raw trace IDs never widen the viewport.
- **Numeric Stability:** Apply `tabular-nums` on **every** VND price, auction current bid, increment pill, countdown timer, wallet balance, SLA timer, and percentage KPI.

---

## 3. Shared Foundation Prerequisites (Execute Once Before Multi-Role Work)

1. **Vite Vendor Splitting (`frontend/vite.config.js`):**
   Add `build.rollupOptions.output.manualChunks` (keep existing `plugins`, `server.proxy`, `test` untouched):
   ```js
   build: {
     rollupOptions: {
       output: {
         manualChunks: {
           'vendor-react': ['react', 'react-dom'],
           'vendor-motion': ['motion'],
           'vendor-realtime': ['@stomp/stompjs'],
           'vendor-forms': ['react-hook-form'],
         },
       },
     },
   },
   ```
2. **Auth-Aware Realtime Deferral (`src/App.jsx` & `src/main.jsx`):**
   - Lazy-load `ChatWidget` via `lazyNamed(() => import('./components/chat/ChatWidget'), 'ChatWidget')` wrapped in `<Suspense fallback={null}>` and render **only when `Boolean(currentUser)`** so unauthenticated Guests do not pull chat/STOMP into initial boot.
3. **Create `<OptimizedImage />` (`src/components/common/OptimizedImage.jsx`):**
   - Enforce `aspectRatio`, `priority` (`eager` + `fetchPriority="high"` + `decoding="sync"` vs `lazy` + `decoding="async"`), skeleton pulse, and clean broken-image fallback without layout shift.
4. **Root Overflow Discipline:**
   - **Never** add `overflow-x-hidden` on `html` or `body` (breaks sticky `CatalogHeader`, `SellerHeader`, `AdminHeader`). Always fix overflowing flex/grid items using `min-w-0`, `max-w-full`, `truncate`, or `break-words`.

---

## 4. Role-by-Role, Screen-by-Screen & Context Matrices

### Role 1: GUEST & BUYER (First-Visit Speed, 360px Conversion, Live Auction Stability)

> **Access & Workspace Rules (`src/utils/auth.js`):**
> - **Guest:** Restricted to `PUBLIC` routes (`/`, `/products`, `/products/:slug`, `/auctions`, `/auctions/:id`, `/stores/:id`, `/cart`, `/private-sales`). Zero unnecessary auth/seller/admin bundle downloads.
> - **Buyer:** Adds `AUTHENTICATED` routes (`/checkout`, `/orders`, `/orders/:id`, `/wallet`, `/profile`, `/notifications`, `/support`).
> - **Dual-Role Switcher:** A `SELLER` switched to `BUYER` workspace (`getWorkspaceMode(currentUser) === ROLES.BUYER`) views storefront/product pages as a Buyer—Seller-only preview widgets (`SellerProductDetailView`) must stay `lazy()` and never load in Buyer mode.

| Screen (`Route`) | User Context | Bundle & Splitting Strategy | Image Strategy (`OptimizedImage`) | Flexible Responsive Adaptation |
| :--- | :--- | :--- | :--- | :--- |
| **CatalogHeader & Footer** (Global Buyer Shell) | Search, autocomplete, category mega-menu, cart badge, workspace toggle | Keep `CatalogHeader` lean; lazy-load `CatalogFooter` and search history dropdown heavy panels if needed. | Nav brand SVG/icon inline; search suggestion thumbs `w-10 h-10 loading="lazy"`. | Compact `< 64px` mobile top row; slide-out/accordion mobile menu (`min-h-[44px]` links); prevent category chips from pushing page wider than `100vw`. |
| **HomePage** (`/`, `/home`) | First impression / SEO & Guest discovery (LCP critical) | Eager: `CatalogHeader` + `HomeHeroBanner`. Viewport-lazy (`IntersectionObserver` + `lazy()`): `HomeLiveAuctionsSection`, `HomeTrendingProductsSection`, `HomePersonalizedFeedSection`, `CatalogFooter`. | **Hero Slide 1:** `priority={true}`. **Slides 2–5, Category icons, Live Auctions, Trending Cards, Recently Viewed:** `priority={false}` (`loading="lazy"`). | Category/Product grid `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4`; horizontal scroll sections use `snap-x` on mobile and `44x44px` controls on desktop. |
| **ProductListPage & SellerStorePage** (`/products`, `/marketplace`, `/stores/:id`) | High-volume browsing, multi-filter discovery, pagination | Keep `ProductCard` / `StoreProductCard` / `PaginationBar` eager; lazy-load mobile filter modal/drawer. | `aspect-square` (Retail) / `aspect-[4/3]` (`loading="lazy"`); fixed `line-clamp-2 min-h-[2.5rem]` title slot to eliminate CLS. | `< md`: slide-over Filter `<Dialog>` with `min-h-[44px]` filter pills; `>= md`: sticky left filter rail + responsive 3–4 col grid. |
| **ProductDetailPage** (`/products/:slug`, `/real-estate`, `/jobs`) | **4 dynamic branches:** Retail Buy-Now, Real Estate, Jobs, or Seller Workspace Preview | **Split the 210.56 KB chunk:** `lazy()` import `RealEstateDetailView`, `JobDetailView`, `SellerProductDetailView`, `ProductTabs`, `RelatedProductsSection` so each visit loads only its active branch. | **Primary gallery hero:** `priority={true}` (`aspect-square` or `aspect-[4/3]`). **Thumbnails, store avatar, related items:** `loading="lazy"`. | `< md`: sticky bottom CTA bar (`Mua ngay` / `Thêm vào giỏ`, `min-h-[44px]`), horizontally scrollable variant thumbnails, wrappable attribute chips (`flex-wrap gap-2`). |
| **AuctionDiscoveryPage & PrivateSalesPage** (`/auctions`, `/private-sales`) | Browsing live/upcoming auctions & concierge lots | Keep `PersonalBidsHistoryPanel`, `PrivateConciergeModal`, and `CatalogFooter` lazy-loaded. | Lot thumbnails `loading="lazy"` with `aspect-[4/3]`. | `1–2` col cards on mobile (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`); `tabular-nums` on countdown timers & current bids. |
| **LiveAuctionRoomPage** (`/auctions/:id`, `/live-auction`) | Real-time `@stomp/stompjs` bidding (`<= 300ms` bid path SLA) | Keep active bid form + live STOMP feed eager; keep `AuctionSellerCard`, `AuctionCertificateCard`, `AuctionSettlementCard`, `CatalogFooter` lazy-loaded. | Active lot gallery main image `priority={true}`; secondary gallery thumbnails `loading="lazy"`. | `< md`: place current bid, `tabular-nums` countdown, quick-increment pills, and primary **Đặt giá** button (`min-h-[48px]`) above fold; **Tier 1** responsive bid history (cards on mobile / table `>= md`). |
| **ShoppingCartPage & CheckoutPage** (`/cart`, `/checkout`, `/payment/qr`, `/payment/result`) | Cart review, shipping selection, Escrow payment & VNPAY QR | **Split `CheckoutPage` (96.69 KB):** `lazy()` load QR scanner/display sub-view, voucher selector modal, and address picker modal on demand. | Item thumbnails `w-16 h-16 sm:w-20 sm:h-20` (`loading="lazy"`); payment QR `max-w-full aspect-square`. | `< lg`: single-column flow with sticky bottom checkout total bar; `>= lg`: 2-column form + sticky summary card; `min-h-[48px]` payment method cards. |
| **OrdersBidsHistoryPage & OrderDetailPage** (`/orders`, `/orders/:id`, `/bids`) | Tracking escrow orders, shipments, reviews, refunds | Lazy-load `PersonalBidsHistoryPanel`, `CarrierMapModal`, `OrderRefundReturnModal`, `ProductReviewModal` (intent-prefetch on action hover). | Order item & review photos `loading="lazy"` inside fixed square thumbs. | Responsive `OrderCard` / `TransactionCard` stacking (`flex-col sm:flex-row min-w-0`); vertical step timeline on mobile; `min-h-[44px]` action buttons. |
| **UserProfilePage & BuyerWalletPage** (`/profile`, `/wallet`, `/notifications`, `/support`) | Multi-tab profile, interactive address map, payment methods, KYC/OTP wallet | **Split `UserProfilePage` (128.7 KB):** `lazy()` load `ProfileAddressesTab`, `InteractiveAddressMapPicker`, `ProfilePaymentMethodsTab`, `ProfileReputationTab`, `ProfileSecurityTab`, `WithdrawOtpModal`, `NotificationPreferencesModal`. | Avatar `priority={true}` if visible on profile header; bank/QR marks `loading="lazy"`. | Horizontal scrollable tab pills (`overflow-x-auto min-h-[44px]`); **Tier 1** card-table hybrid for `BuyerWalletPage` transaction tables. |

---

### Role 2: SELLER (Dual Workspace Synchronization, Media Forms, Fulfillment Throughput)

> **Access & Workspace Rules (`src/utils/auth.js`):**
> - Seller Hub routes (`/seller/*`, `/dashboard`) enforce `ROLES.SELLER` (`ADMIN` is blocked for isolation).
> - Sellers inspect products/auctions on mobile **and** run bulk fulfillment/inventory/catalog edits on desktop.

| Screen (`Route`) | User Context | Bundle & Splitting Strategy | Image Strategy | Flexible Responsive & Table Adaptation |
| :--- | :--- | :--- | :--- | :--- |
| **SellerHeader** (Global Seller Shell) | Navigating across 8 Seller Hub modules + switching `SELLER <-> BUYER` mode | Keep header lightweight; share `components/ui/` primitives (`Button`, `Badge`). | Store avatar `w-8 h-8 rounded-full object-cover`. | **Gap Fix (`SellerHeader.jsx:429`):** Keep `overflow-x-auto` desktop pills for `lg+`, and add a `lg:hidden` slide-out mobile drawer (mirroring `AdminHeader.jsx`) with `min-h-[44px]` nav links & workspace switch button so `360px` phones have clean thumb navigation. |
| **SellerDashboardPage** (`/seller`, `/dashboard`) | Daily revenue, order attention & auction alerts | Lazy-load `RevenueAnalyticsCard` / `AuctionPerformanceCard` heavy visualization blocks if extended; keep `KpiSummaryGrid` & `QuickActionsBar` immediate. | `TopProductsTable` thumbnails `w-10 h-10 loading="lazy"`. | KPI cards `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`; **Tier 2** `TopProductsTable` in `overflow-x-auto` inside `min-w-0` card wrapper. |
| **SellerCreateProductPage & SellerProductsPage** (`/seller/products/*`) | Creating/editing multi-variant products, bulk media upload, reviewing buyer feedback | Keep `DeleteProductModal`, `ManageVariantsModal`, `ProductReviewsDetailModal` lazy-loaded (with intent prefetch). **Split `SellerCreateProductPage` (107.38 KB):** `lazy()` load `ProductMediaCard` uploader / heavy variant matrix panel when expanded. | Upload preview & `ProductsTable` thumbnails use fixed `aspect-square` + `decoding="async"`. | Stack 2-column create layout (`grid-cols-1 lg:grid-cols-3`); sticky mobile Save/Publish footer (`min-h-[44px]`); **Tier 2** sticky-column `overflow-x-auto` on `ProductsTable` & `ManageVariantsModal` table. |
| **SellerOrdersPage & SellerInventoryPage** (`/seller/orders`, `/seller/inventory`) | Confirming orders, printing shipping labels, stock audits & batch restock | Keep `OrderDetailDrawer`, `PrintShippingLabelModal`, `AdjustStockModal`, `BatchRestockModal`, `InventoryAuditModal` lazy-loaded. | SKU thumbnails `w-10 h-10 loading="lazy"`. | **Tier 2** tables (`OrdersTable`, `InventoryTable`): pin order/SKU column + action column on mobile scroll; collapse secondary columns (`hidden md:table-cell`); `min-h-[40px]`–`44px` fulfillment buttons. |
| **SellerAuctionsPage, Promotions, Categories, Wallet** (`/seller/auctions`, `/promotions`, `/categories`, `/wallet`) | Scheduling auctions (`DateTimePicker`), voucher campaigns, category mapping, revenue payouts | Keep `CreateAuctionModal`, `CancelAuctionModal`, `AuctionBidHistoryDrawer`, `AuctionInquiriesDrawer`, `CreateSellerPromotionModal`, `SellerPromotionDetailDrawer`, `AddSellerCategoryModal` lazy-loaded. | Lot/category thumbnails `loading="lazy"`. | **Tier 2** `overflow-x-auto` on `AuctionsTable`, `SellerPromotionTable`, `SellerCategoriesPage` table, and both `SellerWalletPage` tables; enforce `tabular-nums` for prices, commissions, and payout timers. |
| **StoreRegisterPage** (`/seller/register`) | Buyer -> Seller onboarding KYC & bank verification | Keep light; lazy-load any optional document zoom modal. | KYC upload previews `aspect-video object-contain`. | Single-column mobile form (`w-full max-w-2xl`), `min-h-[44px]` bank selector & file picker controls. |

---

### Role 3: ADMIN (Strict Portal Isolation, High-Density Tables, Forensics & Modals)

> **Access & Workspace Rules (`src/utils/auth.js`):**
> - `ROLES.ADMIN` is strictly isolated via `ADMIN_PORTAL_ONLY` to `/admin/*` and `/support/tickets/*`—Admin bundles must never depend on Buyer storefront/cart chunks.
> - Desktop-first operational console that **must stay usable on `360px-768px` tablet/mobile triage** via contained table scrolling, responsive toolbars, and scrollable drawers.

| Screen (`Route`) | User Context | Bundle & Splitting Strategy | Image / Payload Strategy | Flexible Responsive & Table Adaptation |
| :--- | :--- | :--- | :--- | :--- |
| **AdminHeader** (Global Admin Shell) | Portal switching across governance, escrow, catalog, disputes, logs | Keep isolated from Buyer/Seller bundles; share only `Icon` + `components/ui/`. | Admin badge/avatar fixed `w-8 h-8`. | Preserve `lg:hidden` drawer (`isMobileMenuOpen`); enforce `min-h-[44px]` tap targets and `max-h-[calc(100vh-64px)] overflow-y-auto`. |
| **AdminDashboard, Commerce, Transaction** (`/admin`, `/admin/commerce`, `/admin/transactions`) | Executive KPIs, escrow GMV ledger, settlement monitoring | Keep chart/analytics sub-panels modular and lazy-loadable if heavy deps are introduced. | Icon-driven (zero heavy hero images). | KPI grids `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`; **Tier 3** `overflow-x-auto` wrappers around `AdminDashboard`, `Commerce`, and `Transaction` tables; `tabular-nums` on every VND ledger figure. |
| **AdminOrderManagementPage, Auctions & Disputes** (`/admin/orders`, `/auctions`, `/disputes`) | Escrow force-release, live bid monitoring, dispute arbitration | Keep `OrderDetailDrawer`, `ForceReleaseEscrowModal`, `LiveBidStreamModal`, `ForceCancelModal`, `CreateAuctionModal` (**57.33 KB**), `DisputeDetailDrawer`, `ArbitrateDisputeModal` lazy-loaded (intent-prefetch on button hover). | Dispute proof images `loading="lazy"` (`aspect-video object-contain` inside drawer). | **Tier 3** `overflow-x-auto w-full` around `OrderTable`, `AdminAuctionTable`, `DisputeTable`; responsive modals (`w-[calc(100vw-1.5rem)] max-w-2xl max-h-[90dvh]`). |
| **AdminUserManagementPage, UserDetail & Roles** (`/admin/users`, `/admin/users/:id`, `/admin/roles`, `/admin/store-approvals`) | KYC verification, user telemetry logs, RBAC permission matrix | Keep `CreateUserModal`, `UserDetailDrawer`, `RolePermissionModal`, `CreateRoleModal` lazy-loaded; split `AdminUserDetailPage` tabs cleanly if growing > 60 KB. | KYC ID card / store document images `loading="lazy"` (`decoding="async"`). | **Tier 3** `overflow-x-auto` around `UserTable`, `RoleTable`, `AdminStoreApprovalsPage` table, and both `AdminUserDetailPage` tables; permission checkboxes >= `44x44px` hit wrapper on touch screens. |
| **AdminProductManagementPage, Categories & Promotions** (`/admin/products`, `/categories`, `/promotions`) | Catalog moderation, 3-level category tree & seller mapping review | Already well split: keep `ProductDetailModal`, `CreateProductModal`, `CategoryMappingTable`, `CategoryMappingDetailModal`, `QuickRejectModal`, `CreateCategoryModal`, `DeleteCategoryModal`, `CreatePromotionModal` lazy-loaded. | Table thumbs `w-11 h-11 loading="lazy"`. | **Tier 3** `overflow-x-auto` around `CategoryTreeTable` (`min-w-[340px]` col), `CategoryMappingTable`, `AdminProductTable`, `PromotionTable`; replace rigid filter widths with `w-full sm:w-auto sm:min-w-[240px]`. |
| **AdminAuditLogsPage, EventLogs & Tickets** (`/admin/audit-logs`, `/event-logs`, `/tickets/*`) | Cryptographic audit verification, outbox/Kafka payload inspection, SLA tickets | Keep `AuditIntegrityModal`, `AuditPayloadInspectorModal`, `EventPayloadModal` lazy-loaded so JSON inspection stays out of list chunk. | Ticket attachments `loading="lazy"` inside fixed preview frames. | **`AuditLogTable.jsx` (`min-w-[1100px]`):** guarantee outer `overflow-x-auto max-w-full`; update `AuditToolbar` search box from fixed `min-w-[260px]` to `w-full sm:min-w-[260px]`; JSON inspector `<pre>` must use `overflow-x-auto break-all`. |

---

## 5. Extensibility Playbook (Adding New Nexus Screens)

Whenever a new feature, role workflow, or microservice UI is added to `frontend/`:

1. **Classify Access (`src/utils/auth.js`):** Assign `PUBLIC`, `GUEST_ONLY`, `AUTHENTICATED`, `SELLER`, or `ADMIN` (respecting `ADMIN_PORTAL_ONLY` isolation).
2. **Register Route Lazily (`src/App.jsx`):** Add via `lazy()` or `lazyNamed()`; never statically import a page or cross-role view into `App.jsx`.
3. **Select Image Profile (Section 2.2):** Assign `priority={true}` **only** if it is the primary above-the-fold LCP asset; otherwise default to `priority={false}` (`loading="lazy"`) with explicit `aspect-*`.
4. **Select Table Density Tier (Section 2.3):** Tier 1 (Buyer card-table hybrid), Tier 2 (Seller sticky-col scroll table), or Tier 3 (Admin forensic scroll table + inspector drawer).
5. **Apply Domain Standards (`CODING_RULES.md`):** Use `<Icon name="..." />`, `components/ui/` primitives, `Nimbus Sans`, `tabular-nums`, UTC conversion at display only, and zero hardcoded mock fallbacks.

---

## 6. Flexible Verification Gates

Choose the verification gate matching your selected Execution Mode (Section 1):

### Gate A: Fast Scoped Gate (Mode A / Single-Screen or Component Changes)
```bash
cd frontend
npx vitest run <path-to-affected-test-file(s)>
npm run lint
```
Verify:
- Zero ESLint errors.
- Affected unit tests pass without skipped assertions.
- On `360px` & `1440px` preview: zero unintended page-level horizontal scroll, `tabular-nums` on numbers, `44x44px` touch targets on primary actions.

### Gate B: Full Release Gate (Mode B / C / D / E / `vite.config.js` / Shared UI Changes)
```bash
cd frontend
npm run lint
npx vitest run
npm run build
```
Verify:
- `eslint .` passes with **0 errors**.
- Full Vitest suite passes completely.
- Compare `dist/assets/` against baseline (`index-*.js`: **710.6 KB**, `ProductDetailPage-*.js`: **210.56 KB**, `UserProfilePage-*.js`: **128.7 KB**, `SellerCreateProductPage-*.js`: **107.38 KB**, `CheckoutPage-*.js`: **96.69 KB**) — confirm Rollup chunk warnings (`> 500 KB`) are eliminated and vendor chunks split cleanly.
- Role isolation spot-checks:
  - **Guest `/`:** No `@stomp/stompjs` chat chunk fetched on boot; Slide 1 image `loading="eager"` + `fetchPriority="high"`.
  - **Seller:** `SELLER <-> BUYER` workspace switcher works cleanly; mobile `SellerHeader` menu usable at `360px`.
  - **Admin:** `ADMIN_PORTAL_ONLY` enforced; `AuditLogTable` (`min-w-[1100px]`) and wide inspection modals scroll internally without breaking header or viewport.
