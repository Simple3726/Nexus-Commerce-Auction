# NEXUS CATALOG SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-02-CATALOG` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `NEXUS Catalog Service Use Case Specification v1.3.8 (15 Oct 2026)` |
| **Service Scope** | `services/catalog-service` (Port `8082`, Schema `catalog_svc`, 17 REST Controllers, 22 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision & Traceability Summary (v1.3.8 Oct 2026 → v2.0 Nov 2026 As-Built)

All `[OPEN]` and *"Not implemented yet"* flags from v1.3.8 have been resolved against the live implementation, redundant sub-variant IDs (`-AG/-AS/-SS/-PG/-PS/-SR/-AA/-SE`) are cleanly consolidated with full traceability, and **8 major implemented modules** are newly documented (`UC-CAT-16` – `UC-CAT-23`).

| Old UC ID (v1.3.8) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-CAT-01` (Create Product) | **Revised** | `UC-CAT-01` | Supports 4 `ProductDomainType` verticals (`STANDARD`, `JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`), `ProductCondition` (`NEW`, `LIKE_NEW`, `USED`), `ProductStatus` (`DRAFT`, `ACTIVE`, `INACTIVE`), VND pricing. |
| `UC-CAT-02` (Update Product) | **Revised** | `UC-CAT-02` | `PATCH /api/v1/products/{id}`; emits `product.status_changed.v1` when deactivated so `auction-service` cancels unstarted auctions. |
| `UC-CAT-03` (Delete Product) | **Revised** | `UC-CAT-03` | `DELETE /api/v1/products/{id}` (soft delete); emits `product.deleted.v1`. |
| `UC-CAT-04` (View Product) | **Revised** | `UC-CAT-04` | `GET /api/v1/products/{id}` + `GET /api/v1/products/{productId}/seller` (seller profile snapshot). |
| `UC-CAT-05` (List Products) | **Revised** | `UC-CAT-05` | Public `GET /api/v1/products` + Seller `GET /api/v1/products/seller` & `GET /api/v1/seller/products`. |
| `UC-CAT-06` (`-AG`, `-AS`, `-SS`) | **Consolidated** | `UC-CAT-06` | Implemented: Admin `POST /api/v1/admin/categories` & `POST /api/v1/categories` (`GLOBAL`), Seller `POST /api/v1/seller/categories` (`STORE`); max depth `3`, auto-slug max `165` chars. |
| `UC-CAT-07` (`-AG`, `-AS`, `-SS`) | **Consolidated** | `UC-CAT-07` | Implemented: `PATCH /api/v1/admin/categories/{id}` & store category updates. |
| `UC-CAT-08` (`-AG`, `-AS`, `-SS`) | **Consolidated** | `UC-CAT-08` | Implemented: `DELETE /api/v1/admin/categories/{id}` & `DELETE /api/v1/categories/{id}` with visibility cascade. |
| `UC-CAT-09` (`-PG`, `-PS`, `-SR`) | **Consolidated** | `UC-CAT-09` | Implemented: `GET /api/v1/categories/{id}` and SEO slug lookup `GET /api/v1/categories/by-slug/{slug}`. |
| `UC-CAT-10` & `UC-CAT-11` (`-AA`, `-SE`) | **Consolidated** | `UC-CAT-10` | Implemented: `GET /api/v1/categories`, `GET /api/v1/seller/categories`, `GET /api/v1/categories/{id}/products` with `EffectiveProductVisibilityReason` evaluation & `CategoryProductSort` (`NEWEST`, `PRICE_ASC`, `PRICE_DESC`). |
| `UC-CAT-12` & `UC-CAT-13` (Search & Filter) | **Revised** | `UC-CAT-11` | Fully implemented PostgreSQL FTS + `pg_trgm` search (`GET /api/v1/search`) & `GET /api/v1/search/autocomplete` with 5 sorts (`newest`, `relevance`, `popular`, `price_asc`, `price_desc`). |
| `UC-CAT-14` (Discover Related) | **Revised** | `UC-CAT-12` | Implemented: `GET /api/v1/search/{id}/similar`, `/compatible` (and mirrored under `/api/v1/products/{id}/similar|compatible`). |
| `UC-CAT-15` (Downstream Snapshot) | **Revised** | `UC-CAT-13` | Implemented via `InternalCatalogController`: SKU ownership check, batch SKU snapshots, batch product categories, and stock set/delta sync (`/api/v1/internal/catalog/**`). |
| — | **NEW** | `UC-CAT-16` | **Manage Product Variants & Fulfillment Stock Sync** (`catalog.product_variant_created/updated/deleted.v1`). |
| — | **NEW** | `UC-CAT-17` | **Retrieve Dynamic Category Attributes** (`GET /api/v1/categories/{categoryId}/attributes`). |
| — | **NEW** | `UC-CAT-18` | **STORE-to-GLOBAL Category Mapping & Admin Review Queue** (`/admin/category-mappings`, `/category-mappings/review-queue`). |
| — | **NEW** | `UC-CAT-19` | **Admin Product Moderation (Hide / Unhide & Audit)** (`/api/v1/admin/products/{productId}/hide|unhide`). |
| — | **NEW** | `UC-CAT-20` | **MinIO Media Upload & Cleanup (Product Images, Avatar, KYC Docs)** (`5MB`, max `8` files, magic-byte validation). |
| — | **NEW** | `UC-CAT-21` | **Jobs Vertical — Job Applications & Private CV Upload** (`10MB` PDF/DOCX in `nexus-private-cvs`). |
| — | **NEW** | `UC-CAT-22` | **Private Sales Vertical — Concierge Inquiry Lifecycle** (`PRV-INQ-*`, Buyer & Seller workflows). |
| — | **NEW** | `UC-CAT-23` | **AI Shopping Assistant & User Interest Profile Sync** (Gemini 2.5 Flash + Rule-Engine Fallback, 30 req/min). |

---

## 2. Revised Core Use Cases (`UC-CAT-01` – `UC-CAT-13`)

### UC-CAT-01 – Create Product Listing (Multi-Domain)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-01` – Create Product Listing (Multi-Domain) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `catalog-service`, `fulfillment-service`, `notification-service` |
| **Trigger** | Seller submits a new product listing form in Seller Center. |
| **Description** | Creates a product under one of four supported verticals (`STANDARD`, `JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`), attaching category memberships, dynamic attributes, media URLs, optional initial variants, and VND pricing. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_SELLER` with an active approved store.<br>`PRE-2`: Referenced categories exist and belong to `GLOBAL` or Seller's own `STORE`. |
| **Post-conditions** | `POST-1`: Product persisted in `catalog_svc.products` (`DRAFT` or `ACTIVE`).<br>`POST-2`: Any initial variants emit `catalog.product_variant_created.v1` to `fulfillment-service` (`WH_001`).<br>`POST-3`: `PRODUCT_CREATED` event emitted to `notification-service`. |
| **Normal Flow** | 1. Seller uploads product images (`UC-CAT-20`) and selects category & domain type (`STANDARD`, `JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`).<br>2. Seller submits title, description, `price` (VND), `condition` (`NEW`/`LIKE_NEW`/`USED`), attributes, media, and category IDs to `POST /api/v1/products`.<br>3. System validates ownership of any `STORE` categories, generates SEO slug, persists product + category links + attributes + variants.<br>4. System writes Outbox events (`catalog.product_variant_created.v1`, `PRODUCT_CREATED`) and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Save as Draft** — Seller sets `status = DRAFT`; product is visible only to Seller until activated. |
| **Exceptions** | `1-EF`: **Invalid Category Ownership / Depth** — Returns `400/403`.<br>`2-EF`: **Negative Price or Missing Required Vertical Metadata** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | High — Core seller onboarding & merchandising flow. |
| **Business Rules** | `BR-1`: Supported domains: `STANDARD`, `JOBS`, `REAL_ESTATE`, `PRIVATE_SALES`; conditions: `NEW`, `LIKE_NEW`, `USED`.<br>`BR-2`: Storefront visibility still requires `EffectiveProductVisibilityReason == VISIBLE` (approved global category mapping if assigned to a `STORE` category). |
| **Other Information** | Endpoint: `POST /api/v1/products`. |
| **Assumptions** | `AS-1`: Media URLs were uploaded via MinIO (`UC-CAT-20`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[Upload Images & Fill Product Form] --> S2[POST /api/v1/products]
    end
    subgraph Catalog["catalog-service"]
        C1{ROLE_SELLER & Valid Categories/Fields?}
        C2[Persist Product + Variants + Outbox Events]
        C3[Return 400/403]
    end
    subgraph Downstream["fulfillment-service + notification-service"]
        D1[Sync Initial SKU Stock in WH_001 & Notify]
    end
    S2 --> C1
    C1 -->|Yes| C2 --> D1
    C1 -->|No| C3
```

---

### UC-CAT-02 – Update Product Listing

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-02` – Update Product Listing |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Seller (Owner) |
| **Secondary Actors** | `auction-service`, `notification-service` |
| **Trigger** | Seller edits an existing product's metadata, price, media, categories, or status (`DRAFT`/`ACTIVE`/`INACTIVE`). |
| **Description** | Updates a Seller's owned product partially (`PATCH`) while preserving integrity with active auctions and propagating status transitions downstream. |
| **Preconditions** | `PRE-1`: Caller is the owning `ROLE_SELLER` (or `ROLE_ADMIN`) and product is not soft-deleted. |
| **Post-conditions** | `POST-1`: Product record updated.<br>`POST-2`: If status changed to `INACTIVE`, `product.status_changed.v1` is emitted to `auction-service`; `PRODUCT_UPDATED` emitted to `notification-service`. |
| **Normal Flow** | 1. Seller sends modified fields to `PATCH /api/v1/products/{id}`.<br>2. System verifies ownership, validates new price/categories/status, updates entity, emits Outbox event(s), and returns updated product DTO. |
| **Alternative Flows** | `1-AF`: **Deactivate Product** — Setting `status = INACTIVE` immediately hides product (`PRODUCT_INACTIVE`) and notifies `auction-service` to cancel any `DRAFT`/`SCHEDULED` auctions on its SKUs. |
| **Exceptions** | `1-EF`: **Not Product Owner** — Returns `403 Forbidden`.<br>`2-EF`: **Product Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | High — Daily inventory/pricing maintenance. |
| **Business Rules** | `BR-1`: Ownership verification checks `product.sellerId == currentUserId`. |
| **Other Information** | Endpoint: `PATCH /api/v1/products/{id}`. Events: `product.status_changed.v1`, `PRODUCT_UPDATED`. |
| **Assumptions** | `AS-1`: Active auctions keep immutable product snapshots so live bidding is unaffected. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[PATCH /api/v1/products/id]
    end
    subgraph Catalog["catalog-service"]
        C1{Owner & Valid Payload?}
        C2[Update Product + Emit Outbox Events]
        C3[Return 400/403/404]
    end
    S1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CAT-03 – Soft-Delete Product Listing

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-03` – Soft-Delete Product Listing |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Seller (Owner) / Administrator |
| **Secondary Actors** | `auction-service`, `notification-service` |
| **Trigger** | Seller deletes a product listing from Seller Center. |
| **Description** | Soft-deletes a product so it disappears immediately from public search/storefront (`PRODUCT_SOFT_DELETED`) while preserving order/auction historical references. |
| **Preconditions** | `PRE-1`: Caller owns the product (or is `ROLE_ADMIN`).<br>`PRE-2`: Product SKUs are not locked in an `ACTIVE` live auction. |
| **Post-conditions** | `POST-1`: Product is marked soft-deleted (`deleted_at` set).<br>`POST-2`: `product.deleted.v1` and `PRODUCT_DELETED` events are published via Outbox. |
| **Normal Flow** | 1. Seller calls `DELETE /api/v1/products/{id}`.<br>2. System verifies ownership and checks auction references if applicable.<br>3. System soft-deletes product and emits `product.deleted.v1` via Outbox (`auction-service` cancels any `DRAFT`/`SCHEDULED` auctions referencing it).<br>4. Returns `204 No Content` / `200 OK`. |
| **Alternative Flows** | `1-AF`: **Already Deleted** — Returns `404 Not Found`. |
| **Exceptions** | `1-EF`: **Unauthorized Seller** — Returns `403 Forbidden`.<br>`2-EF`: **Referenced by Active Auction** — Returns `409 Conflict`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Catalog pruning. |
| **Business Rules** | `BR-1`: Soft-delete only; hard deletion is prohibited to maintain historical order/auction snapshots. |
| **Other Information** | Endpoint: `DELETE /api/v1/products/{id}`. Event: `product.deleted.v1`. |
| **Assumptions** | `AS-1`: Past orders and active auctions hold denormalized product snapshots. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[DELETE /api/v1/products/id]
    end
    subgraph Catalog["catalog-service"]
        C1{Owner & Not in Active Auction?}
        C2[Soft-Delete + Emit product.deleted.v1]
        C3[Return 403/409]
    end
    S1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CAT-04 – View Product Details & Seller Store Info

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-04` – View Product Details & Seller Store Info |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller / Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | User opens a Product Detail Page (PDP). |
| **Description** | Retrieves full product specifications, variants, media gallery, domain-specific metadata, effective visibility status, and the owning Seller's store profile. |
| **Preconditions** | `PRE-1`: Product exists and satisfies visibility policy (`VISIBLE` for public; owner/admin may inspect hidden/draft items). |
| **Post-conditions** | `POST-1`: Complete product DTO and seller summary are returned. |
| **Normal Flow** | 1. Client calls `GET /api/v1/products/{id}`.<br>2. System resolves actor role (`CatalogActorRole`: `BUYER`/`SELLER`/`ADMIN`) and evaluates `EffectiveProductVisibilityReason`.<br>3. Client optionally fetches Seller profile summary via `GET /api/v1/products/{productId}/seller` (backed by `user-service`).<br>4. System returns full product details including variants, images, attributes, and vertical payload. |
| **Alternative Flows** | `1-AF`: **Owner / Admin Preview** — Owning Seller or Admin can view `DRAFT`, `INACTIVE`, `INDIVIDUALLY_HIDDEN`, or `GLOBAL_MAPPING_HIDDEN` products with explicit visibility reason indicator. |
| **Exceptions** | `1-EF`: **Hidden/Inactive/Deleted Product Accessed by Guest/Buyer** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Most heavily requested storefront endpoint. |
| **Business Rules** | `BR-1`: Public visibility requires `EffectiveProductVisibilityReason == VISIBLE`. |
| **Other Information** | Endpoints: `GET /api/v1/products/{id}`, `GET /api/v1/products/{productId}/seller`. |
| **Assumptions** | `AS-1`: Product reviews and sales counts are fetched in parallel from `commerce-service`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer / Seller"]
        U1[GET /api/v1/products/id & /seller]
    end
    subgraph Catalog["catalog-service"]
        C1[Evaluate EffectiveProductVisibilityReason]
        C2{VISIBLE or Owner/Admin?}
        C3[Return Product + Variants + Seller Info]
        C4[Return 404 Not Found]
    end
    U1 --> C1 --> C2
    C2 -->|Yes| C3
    C2 -->|No| C4
```

---

### UC-CAT-05 – List & Browse Storefront / Seller Products

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-05` – List & Browse Storefront / Seller Products |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | User browses the storefront catalog or Seller opens "My Products" in Seller Center. |
| **Description** | Returns paginated product listings scoped either to publicly visible marketplace items or to the authenticated Seller's full inventory (including `DRAFT`, `INACTIVE`, and hidden statuses). |
| **Preconditions** | `PRE-1`: For seller listings, caller holds `ROLE_SELLER`. |
| **Post-conditions** | `POST-1`: Paginated product list matching filters is returned. |
| **Normal Flow** | 1. Storefront calls `GET /api/v1/products` with pagination, `domainType`, category, and sort parameters `[see 1-AF]`.<br>2. System filters strictly to `EffectiveProductVisibilityReason == VISIBLE` items and returns paginated results. |
| **Alternative Flows** | `1-AF`: **Seller Product List** — Seller calls `GET /api/v1/products/seller` or `GET /api/v1/seller/products`; system scopes by `sellerId == currentUserId` and returns all statuses with moderation/visibility flags. |
| **Exceptions** | `1-EF`: **Invalid Pagination/Sort Parameter** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Storefront homepage and Seller inventory hub. |
| **Business Rules** | `BR-1`: Public listing never leaks `DRAFT`, `INACTIVE`, soft-deleted, or unapproved-mapping products. |
| **Other Information** | Endpoints: `GET /api/v1/products`, `GET /api/v1/products/seller`, `GET /api/v1/seller/products`. |
| **Assumptions** | `AS-1`: Default pagination prevents unbounded table scans. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User / Seller"]
        U1{Storefront or Seller List?}
    end
    subgraph Catalog["catalog-service"]
        C1[Filter VISIBLE Products -> Paginated Page]
        C2[Filter by sellerId All Statuses -> Paginated Page]
    end
    U1 -->|Public| C1
    U1 -->|Seller| C2
```

---

### UC-CAT-06 – Create Category (Admin `GLOBAL` & Seller `STORE`)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-06` – Create Category (Admin `GLOBAL` & Seller `STORE`; consolidates v1.3.8 `-AG/-AS/-SS`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator / Seller |
| **Secondary Actors** | `catalog-service`, `notification-service` |
| **Trigger** | Admin creates a marketplace `GLOBAL` category, or Seller creates a `STORE` category linked to a target `GLOBAL` category. |
| **Description** | Creates hierarchical categories enforcing a strict maximum depth of 3 (`DATABASE_MAX_DEPTH = 3`), deterministic URL slug generation (`max 165 chars`), and automatic creation of a `PENDING` mapping request when a Seller creates a `STORE` category. |
| **Preconditions** | `PRE-1`: Admin holds `ROLE_ADMIN` (for `GLOBAL`) or Seller holds `ROLE_SELLER` (for `STORE`).<br>`PRE-2`: Parent category (if specified) has depth `< 3` and matching scope. |
| **Post-conditions** | `POST-1`: Category persisted with unique slug and valid depth (`1..3`).<br>`POST-2`: For `STORE` category, a `PENDING` mapping request to the target `GLOBAL` category is created (`UC-CAT-18`) and Admin is notified. |
| **Normal Flow** | 1. Admin posts name, optional `parentId`, description, and icon to `POST /api/v1/admin/categories` (or `POST /api/v1/categories`) `[see 1-AF]`.<br>2. System validates hierarchy depth (`<= 3`), generates unique slug (`CategorySlugGenerator`, max 165 chars), persists `GLOBAL` category (`ACTIVE`), and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Seller Creates `STORE` Category** — Seller submits name, optional store `parentId`, and `targetGlobalCategoryId` to `POST /api/v1/seller/categories`; system saves `STORE` category, creates `PENDING` mapping request (`UC-CAT-18`), and emits `CATEGORY_MAPPING_REQUESTED`. |
| **Exceptions** | `1-EF`: **Depth > 3** — `CategoryHierarchyPolicy` rejects with `400 Bad Request`.<br>`2-EF`: **Duplicate Name/Slug in Scope** — Returns `409 Conflict`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Taxonomy growth & seller shop setup. |
| **Business Rules** | `BR-1`: `DATABASE_MAX_DEPTH = 3`; `MAX_BASE_LENGTH = 165` for slugs.<br>`BR-2`: `CategoryScope` is strictly `GLOBAL` or `STORE`. |
| **Other Information** | Endpoints: `POST /api/v1/admin/categories`, `POST /api/v1/categories`, `POST /api/v1/seller/categories`. |
| **Assumptions** | `AS-1`: Root `GLOBAL` categories are seeded during bootstrap. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Actor["Admin / Seller"]
        A1[Submit Category Payload]
    end
    subgraph Catalog["catalog-service"]
        C1{Depth <= 3 & Unique Slug?}
        C2{Scope == STORE?}
        C3[Persist GLOBAL Category]
        C4[Persist STORE Category + PENDING Mapping + Notify Admin]
        C5[Return 400/409]
    end
    A1 --> C1
    C1 -->|No| C5
    C1 -->|Yes| C2
    C2 -->|No| C3
    C2 -->|Yes| C4
```

---

### UC-CAT-07 – Update Category (`GLOBAL` & `STORE`)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-07` – Update Category (`GLOBAL` & `STORE`; consolidates v1.3.8 `UC-CAT-07-*`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator / Seller |
| **Secondary Actors** | `catalog-service`, `notification-service` |
| **Trigger** | Admin modifies a `GLOBAL` category's name, parent, status, or metadata. |
| **Description** | Updates category properties while enforcing acyclic tree structure, max depth `3`, and emitting `CATEGORY_UPDATED` notification events. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN` (for `GLOBAL`) or owns the `STORE` category.<br>`PRE-2`: Reparenting does not create a cycle or push any descendant beyond depth 3. |
| **Post-conditions** | `POST-1`: Category updated and `CATEGORY_UPDATED` emitted. |
| **Normal Flow** | 1. Admin calls `PATCH /api/v1/admin/categories/{id}` with updated fields.<br>2. System validates depth/cycle constraints, updates category, emits `CATEGORY_UPDATED`, and returns updated DTO. |
| **Alternative Flows** | `1-AF`: **Resubmit Store Category Global Mapping** — Seller updates target global mapping via `PATCH /api/v1/category-mappings/{storeCategoryId}` (`UC-CAT-18`). |
| **Exceptions** | `1-EF`: **Cycle or Max Depth Violation** — Returns `400 Bad Request`.<br>`2-EF`: **Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Taxonomy maintenance. |
| **Business Rules** | `BR-1`: Category tree cannot contain cycles and max depth remains `3`. |
| **Other Information** | Endpoint: `PATCH /api/v1/admin/categories/{id}`. |
| **Assumptions** | `AS-1`: Slug stability is preserved unless explicitly changed. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[PATCH /api/v1/admin/categories/id]
    end
    subgraph Catalog["catalog-service"]
        C1{No Cycle & Depth <= 3?}
        C2[Update Category + Emit CATEGORY_UPDATED]
        C3[Return 400/404]
    end
    A1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CAT-08 – Delete Category (`GLOBAL` & `STORE`)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-08` – Delete Category (`GLOBAL` & `STORE`; consolidates v1.3.8 `UC-CAT-08-*`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator / Seller |
| **Secondary Actors** | `catalog-service`, `notification-service` |
| **Trigger** | Admin or Seller deletes an obsolete category. |
| **Description** | Soft-deletes a category, updates product effective visibility if no eligible category remains, and emits `CATEGORY_DELETED`. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN` (for `GLOBAL`) or owns the `STORE` category. |
| **Post-conditions** | `POST-1`: Category marked inactive/deleted; products lacking any remaining active eligible membership evaluate as non-visible; `CATEGORY_DELETED` emitted. |
| **Normal Flow** | 1. Admin calls `DELETE /api/v1/admin/categories/{id}` (or `DELETE /api/v1/categories/{id}`).<br>2. System validates authorization and child constraints, soft-deletes category, emits `CATEGORY_DELETED`, and returns `204/200`. |
| **Alternative Flows** | `1-AF`: **Has Active Child Categories** — System rejects deletion (`409`) until children are relocated or deleted. |
| **Exceptions** | `1-EF`: **Category Not Found / Unauthorized** — Returns `404/403`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Periodic catalog cleanup. |
| **Business Rules** | `BR-1`: Soft-delete preserves historical order analytics category references. |
| **Other Information** | Endpoints: `DELETE /api/v1/admin/categories/{id}`, `DELETE /api/v1/categories/{id}`. |
| **Assumptions** | `AS-1`: `commerce-service` snapshots category names on orders for analytics. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Admin / Seller"]
        A1[DELETE Category]
    end
    subgraph Catalog["catalog-service"]
        C1{Authorized & No Blocking Children?}
        C2[Soft-Delete + Recompute Visibility + Emit CATEGORY_DELETED]
        C3[Return 403/404/409]
    end
    A1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CAT-09 – View Category Details & Resolve by SEO Slug

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-09` – View Category Details & Resolve by SEO Slug (consolidates v1.3.8 `UC-CAT-09-*`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller / Administrator |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | User navigates to a category landing URL (`/category/{slug}`) or fetches category metadata by UUID. |
| **Description** | Resolves a category by UUID or SEO slug, returning breadcrumb hierarchy, child subcategories, scope, and mapping metadata. |
| **Preconditions** | `PRE-1`: Category exists and is active (for public callers). |
| **Post-conditions** | `POST-1`: Category details and tree metadata returned. |
| **Normal Flow** | 1. Client calls `GET /api/v1/categories/by-slug/{slug}` or `GET /api/v1/categories/{id}`.<br>2. System loads category, parent breadcrumbs, and active children, returning `200 OK`. |
| **Alternative Flows** | `1-AF`: **Store Category Slug** — Resolves with store context when requested within a seller storefront. |
| **Exceptions** | `1-EF`: **Slug/ID Not Found or Inactive** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | High — Every category page navigation. |
| **Business Rules** | `BR-1`: Slugs are case-normalized and unique within their scope. |
| **Other Information** | Endpoints: `GET /api/v1/categories/{id}`, `GET /api/v1/categories/by-slug/{slug}`. |
| **Assumptions** | `AS-1`: Frontend routes SEO-friendly category URLs directly to `/by-slug/{slug}`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User / SPA"]
        U1[GET /categories/by-slug/slug or /id]
    end
    subgraph Catalog["catalog-service"]
        C1[Lookup Active Category + Breadcrumb + Children -> 200 OK]
    end
    U1 --> C1
```

---

### UC-CAT-10 – List Categories & Browse Products by Category

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-10` – List Categories & Browse Products by Category (consolidates v1.3.8 `UC-CAT-10/11`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | User opens the mega-menu category tree or filters products inside a specific category. |
| **Description** | Lists `GLOBAL` or `STORE` category hierarchies and retrieves paginated products belonging to a category (including mapped store subcategories) sorted by `NEWEST`, `PRICE_ASC`, or `PRICE_DESC`. |
| **Preconditions** | `PRE-1`: Target category is `ACTIVE`. |
| **Post-conditions** | `POST-1`: Category tree or visible products page returned. |
| **Normal Flow** | 1. Client fetches category list via `GET /api/v1/categories` (or Seller calls `GET /api/v1/seller/categories` to inspect own store categories & mapping statuses).<br>2. User clicks a category; client calls `GET /api/v1/categories/{id}/products?sort=NEWEST&page=0&size=20`.<br>3. System resolves direct + approved mapped store products where `EffectiveProductVisibilityReason == VISIBLE` and returns sorted page. |
| **Alternative Flows** | `1-AF`: **Price Sorting** — User toggles `sort=PRICE_ASC` or `sort=PRICE_DESC` (`CategoryProductSort`). |
| **Exceptions** | `1-EF`: **Category Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Primary storefront browsing flow. |
| **Business Rules** | `BR-1`: `CategoryProductSort` supports `NEWEST`, `PRICE_ASC`, `PRICE_DESC`.<br>`BR-2`: Store categories whose global mapping is `PENDING` or `REJECTED` are excluded from global category product feeds (`GLOBAL_MAPPING_HIDDEN`). |
| **Other Information** | Endpoints: `GET /api/v1/categories`, `GET /api/v1/seller/categories`, `GET /api/v1/categories/{id}/products`. |
| **Assumptions** | `AS-1`: Approved mappings join store products seamlessly under parent global categories. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer"]
        U1[GET /api/v1/categories] --> U2[Select Category -> GET /categories/id/products]
    end
    subgraph Catalog["catalog-service"]
        C1[Return Category Tree]
        C2[Query Direct + Approved Mapped VISIBLE Products]
    end
    U1 --> C1 --> U2 --> C2
```

---

### UC-CAT-11 – Search, Filter & Autocomplete Products

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-11` – Search, Filter & Autocomplete Products (consolidates v1.3.8 `UC-CAT-12/13`) |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer |
| **Secondary Actors** | PostgreSQL (`pg_trgm` & Full-Text Search) |
| **Trigger** | User types a search query in the top search bar or applies multi-facet catalog filters. |
| **Description** | Provides low-latency typo-tolerant autocomplete suggestions and faceted product search powered by PostgreSQL FTS and `pg_trgm` trigram similarity across visible products. |
| **Preconditions** | `PRE-1`: PostgreSQL FTS indexes and `pg_trgm` extension are active. |
| **Post-conditions** | `POST-1`: Ranked suggestions or filtered paginated search results are returned. |
| **Normal Flow** | 1. As user types, frontend debounces calls to `GET /api/v1/search/autocomplete?q=...` to display instant suggestions.<br>2. User submits search with optional filters (`q`, `categoryId`, `domainType`, `minPrice`, `maxPrice`, `condition`, `sort`) to `GET /api/v1/search`.<br>3. `SearchServiceImpl` validates sort (`newest`, `relevance`, `popular`, `price_asc`, `price_desc`), queries visible active products combining FTS rank and trigram similarity, and returns paginated results. |
| **Alternative Flows** | `1-AF`: **Empty Query with Facet Filters** — Returns all visible products matching selected category/price/domain filters. |
| **Exceptions** | `1-EF`: **Invalid Price Range (`minPrice > maxPrice`) or Unsupported Sort** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core product discovery path. |
| **Business Rules** | `BR-1`: `SUPPORTED_SORTS = {"newest", "relevance", "popular", "price_asc", "price_desc"}`.<br>`BR-2`: Only `VISIBLE` products appear in search results. |
| **Other Information** | Endpoints: `GET /api/v1/search`, `GET /api/v1/search/autocomplete`. |
| **Assumptions** | `AS-1`: No separate Elasticsearch cluster is required; PostgreSQL FTS + `pg_trgm` handles current scale. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer"]
        U1[Type Query -> Autocomplete] --> U2[Submit Search & Filters]
    end
    subgraph Catalog["catalog-service (PostgreSQL FTS + pg_trgm)"]
        C1[Return Top Trigram Suggestions]
        C2[Filter VISIBLE Products + Rank & Sort -> Paginated Results]
    end
    U1 --> C1 --> U2 --> C2
```

---

### UC-CAT-12 – Discover Similar & Compatible Products

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-12` – Discover Similar & Compatible Products |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | User scrolls to the "Similar Items" or "Frequently Compatible With" shelves on a Product Detail Page. |
| **Description** | Computes deterministic category, price-band, and attribute-based recommendations for similar alternatives and complementary/compatible accessories. |
| **Preconditions** | `PRE-1`: Anchor product `{id}` exists and is visible. |
| **Post-conditions** | `POST-1`: Ordered list of visible recommended products (excluding the anchor product) is returned. |
| **Normal Flow** | 1. PDP calls `GET /api/v1/search/{id}/similar` and `GET /api/v1/search/{id}/compatible` (also reachable via `/api/v1/products/{id}/similar|compatible`).<br>2. System inspects anchor product's category, domain type, attributes, and price band.<br>3. System ranks matching visible products and returns top recommendations. |
| **Alternative Flows** | `1-AF`: **Sparse Category** — Relaxes price band to parent category so recommendation shelf stays populated. |
| **Exceptions** | `1-EF`: **Anchor Product Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Loaded on every PDP view. |
| **Business Rules** | `BR-1`: Anchor product itself and non-visible products are strictly excluded. |
| **Other Information** | Endpoints: `GET /api/v1/search/{id}/similar`, `GET /api/v1/search/{id}/compatible`. |
| **Assumptions** | `AS-1`: Recommendations execute within `< 150ms` via indexed SQL queries. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["PDP Client"]
        U1[GET /search/id/similar & /compatible]
    end
    subgraph Catalog["catalog-service"]
        C1[Load Anchor Category/Attributes -> Rank VISIBLE Candidates]
    end
    U1 --> C1
```

---

### UC-CAT-13 – Internal SKU Ownership, Batch Snapshot & Stock Synchronization

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-13` – Internal SKU Ownership, Batch Snapshot & Stock Synchronization |
| **Created By** | Catalog Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-15 (Revised: 2026-11-27) |
| **Primary Actor** | `auction-service` / `commerce-service` / `fulfillment-service` |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | A downstream service verifies SKU ownership (Auction creation), fetches authoritative SKU prices/titles/images in batch (Cart/Checkout/Analytics), or syncs available stock back to Catalog. |
| **Description** | Provides five high-performance internal endpoints authenticated via `X-Internal-Token` to preserve cross-service catalog integrity without shared database tables. |
| **Preconditions** | `PRE-1`: Caller supplies valid `X-Internal-Token`. |
| **Post-conditions** | `POST-1`: Authoritative immutable snapshots returned, or variant `stock_quantity` updated atomically. |
| **Normal Flow** | 1. `auction-service` calls `GET /api/v1/internal/catalog/skus/{identifier}/ownership` to confirm Seller owns the SKU and capture an immutable product snapshot.<br>2. `commerce-service` calls `GET /api/v1/internal/catalog/skus/batch` for authoritative Cart/Checkout pricing & variant details, and `GET /api/v1/internal/catalog/products/categories` for analytics category backfill.<br>3. `fulfillment-service` calls `PATCH /api/v1/internal/catalog/skus/{skuId}/stock` (absolute set) or `PATCH /api/v1/internal/catalog/skus/{skuId}/stock-delta` (relative delta) whenever stock adjusts or reservations commit/release. |
| **Alternative Flows** | `1-AF`: **Partial Batch Hit** — Returns found SKU snapshots cleanly; caller flags missing/inactive SKUs. |
| **Exceptions** | `1-EF`: **Invalid Token** — Returns `401/403`.<br>`2-EF`: **Negative Resulting Stock** — Stock delta rejected (`400/409`) or clamped per policy. |
| **Priority** | High |
| **Frequency of Use** | Very High — Backbone of Checkout, Auction creation, and Inventory sync. |
| **Business Rules** | `BR-1`: Downstream services treat `catalog-service` as source of truth for pricing/title/images and `fulfillment-service` as source of truth for reservable inventory. |
| **Other Information** | Controller: `InternalCatalogController` (`/api/v1/internal/catalog/**`). |
| **Assumptions** | `AS-1`: `commerce-service` caches batch snapshots for `30000ms` (`CATALOG_CACHE_TTL_MS`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Downstream["Auction / Commerce / Fulfillment"]
        D1[Call /api/v1/internal/catalog/* with X-Internal-Token]
    end
    subgraph Catalog["catalog-service"]
        C1[Verify Token] --> C2[Return Ownership / Batch Snapshot OR Update SKU Stock]
    end
    D1 --> C1
```

---

## 3. Newly Added Use Cases (`UC-CAT-16` – `UC-CAT-23`)

### UC-CAT-16 – Manage Product Variants & Fulfillment Stock Sync

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-16` – Manage Product Variants & Fulfillment Stock Sync |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller |
| **Secondary Actors** | `catalog-service`, `fulfillment-service` |
| **Trigger** | Seller adds, edits, lists, or removes SKU variants (e.g., Size/Color/Storage) under a product. |
| **Description** | Manages per-SKU pricing, attributes, SKU codes, and initial stock quantities while transactionally emitting Outbox events so `fulfillment-service` provisions and updates corresponding warehouse records in `WH_001`. |
| **Preconditions** | `PRE-1`: Seller owns `{productId}` and product is not soft-deleted. |
| **Post-conditions** | `POST-1`: Variant created/updated/deleted in `catalog_svc.product_variants`.<br>`POST-2`: Outbox emits `catalog.product_variant_created.v1`, `catalog.product_variant_updated.v1`, or `catalog.product_variant_deleted.v1`. |
| **Normal Flow** | 1. Seller lists variants (`GET /api/v1/products/{productId}/variants`).<br>2. Seller adds a variant (`POST /api/v1/products/{productId}/variants`) with unique SKU code, variant attributes, VND price, and initial stock.<br>3. `ProductVariantManager` persists variant (`STATUS_ACTIVE`) and writes `catalog.product_variant_created.v1` to `outbox_event`.<br>4. `fulfillment-service` consumes the event and initializes `WH_001` inventory (`INITIAL_STOCK`).<br>5. Seller updates (`PATCH /{variantId}`) or deletes (`DELETE /{variantId}`) variants, emitting corresponding Outbox events. |
| **Alternative Flows** | `1-AF`: **Deactivate Variant** — Seller patches status to `INACTIVE` to stop new orders while keeping historical SKU records. |
| **Exceptions** | `1-EF`: **Duplicate SKU Code** — Returns `409 Conflict`.<br>`2-EF`: **Non-Owner Access** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Standard SKU lifecycle management. |
| **Business Rules** | `BR-1`: Variant status is `ACTIVE` or `INACTIVE`; every SKU has a globally unique code.<br>`BR-2`: Outbox events guarantee eventual consistency with `fulfillment_svc.inventory`. |
| **Other Information** | Controller: `ProductVariantController` (`/api/v1/products/{productId}/variants/**`). |
| **Assumptions** | `AS-1`: Default warehouse `WH_001` exists in `fulfillment-service`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[POST/PATCH/DELETE /products/id/variants]
    end
    subgraph Catalog["catalog-service"]
        C1[Validate Owner & SKU -> Persist + Write Outbox]
    end
    subgraph Fulfillment["fulfillment-service"]
        F1[Consume variant event -> Init/Update WH_001 Stock]
    end
    S1 --> C1 --> F1
```

---

### UC-CAT-17 – Retrieve Dynamic Category Attributes

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-17` – Retrieve Dynamic Category Attributes |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Seller / Buyer (Storefront Filter UI) |
| **Secondary Actors** | `catalog-service` |
| **Trigger** | Seller chooses a product category while drafting a listing, or Storefront renders category-specific specification filters. |
| **Description** | Returns the schema of dynamic technical attributes (e.g., Brand, RAM, Area m², Salary Range, Provenance) configured for `{categoryId}`. |
| **Preconditions** | `PRE-1`: Category `{categoryId}` exists. |
| **Post-conditions** | `POST-1`: Ordered list of attribute definitions (type, required flag, allowed options) returned. |
| **Normal Flow** | 1. Frontend calls `GET /api/v1/categories/{categoryId}/attributes`.<br>2. System loads category attribute templates (including inherited parent attributes if applicable) and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **No Custom Attributes** — Returns empty list `[]`. |
| **Exceptions** | `1-EF`: **Category Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Driven by product creation form and faceted search UI. |
| **Business Rules** | `BR-1`: Required attributes must be supplied when submitting products in that category. |
| **Other Information** | Endpoint: `GET /api/v1/categories/{categoryId}/attributes`. |
| **Assumptions** | `AS-1`: Attribute metadata is managed per global category taxonomy. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Client["Seller / Storefront UI"]
        U1[Select Category -> GET /categories/id/attributes]
    end
    subgraph Catalog["catalog-service"]
        C1[Return Dynamic Attribute Definitions]
    end
    U1 --> C1
```

---

### UC-CAT-18 – STORE-to-GLOBAL Category Mapping & Admin Review Queue

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-18` – STORE-to-GLOBAL Category Mapping & Admin Review Queue |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator / Seller |
| **Secondary Actors** | `catalog-service`, `notification-service` |
| **Trigger** | Seller creates/resubmits a `STORE` category mapping to a `GLOBAL` category, and Admin reviews the mapping queue. |
| **Description** | Governs taxonomy hygiene by requiring Admin approval (`PENDING → APPROVED | REJECTED`) before products under a Seller's custom `STORE` category surface in global storefront search and browsing. |
| **Preconditions** | `PRE-1`: Store category and target `GLOBAL` category exist.<br>`PRE-2`: Admin holds `ROLE_ADMIN` to approve/reject; Seller owns store category to resubmit. |
| **Post-conditions** | `POST-1`: On `APPROVE`, mapping becomes `APPROVED`, making eligible store products publicly `VISIBLE`.<br>`POST-2`: On `REJECT`, mapping becomes `REJECTED` with review note; products remain `GLOBAL_MAPPING_HIDDEN` until resubmitted.<br>`POST-3`: `CATEGORY_MAPPING_REVIEWED` notifies Seller. |
| **Normal Flow** | 1. Admin inspects pending requests via `GET /api/v1/admin/category-mappings` (or `GET /api/v1/category-mappings/review-queue`) and views detail via `GET /api/v1/admin/category-mappings/{mappingRequestId}`.<br>2. Admin approves (`POST /api/v1/admin/category-mappings/{mappingRequestId}/approve` or `POST /api/v1/category-mappings/{storeCategoryId}/reviews` with `APPROVE`) `[see 1-AF]`.<br>3. System updates `StoreCategoryGlobalMappingStatus` to `APPROVED`, activates global product visibility, and emits `CATEGORY_MAPPING_REVIEWED` to `notification-service`. |
| **Alternative Flows** | `1-AF`: **Reject & Seller Resubmit** — Admin rejects with note (`POST .../reject` or `REJECT`); Seller adjusts target `GLOBAL` category and resubmits via `PATCH /api/v1/category-mappings/{storeCategoryId}`, resetting status to `PENDING`. |
| **Exceptions** | `1-EF`: **Already Reviewed / Invalid Transition** — Returns `409 Conflict`.<br>`2-EF`: **Rejection Missing Reason** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Ongoing marketplace taxonomy curation. |
| **Business Rules** | `BR-1`: `StoreCategoryGlobalMappingStatus` ∈ `{PENDING, APPROVED, REJECTED}`; `MappingReviewDecision` ∈ `{APPROVE, REJECT}`.<br>`BR-2`: Unapproved mappings enforce `EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN`. |
| **Other Information** | Controllers: `AdminCategoryMappingController`, `CategoryMappingReviewController`. |
| **Assumptions** | `AS-1`: Every `STORE` category maps to one authoritative `GLOBAL` category. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Seller["Seller"]
        S1[Submit/Resubmit Store-to-Global Mapping]
    end
    subgraph Admin["Administrator"]
        A1[Inspect Review Queue] --> A2{Decision?}
    end
    subgraph Catalog["catalog-service"]
        C1[Approve -> Products Become VISIBLE]
        C2[Reject -> Keep GLOBAL_MAPPING_HIDDEN]
        C3[Emit CATEGORY_MAPPING_REVIEWED]
    end
    S1 --> A1 --> A2
    A2 -->|APPROVE| C1 --> C3
    A2 -->|REJECT| C2 --> C3 --> S1
```

---

### UC-CAT-19 – Admin Product Moderation (Hide / Unhide & Audit)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-19` – Admin Product Moderation (Hide / Unhide & Audit) |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `catalog-service`, `auction-service`, `notification-service` |
| **Trigger** | Administrator hides a policy-violating product or restores a previously hidden listing after seller remediation. |
| **Description** | Toggles individual product moderation visibility (`INDIVIDUALLY_HIDDEN` vs `VISIBLE`), logs every `HIDE`/`UNHIDE` action with reason in moderation audit tables, and propagates status updates downstream. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`.<br>`PRE-2`: Product exists and is not soft-deleted. |
| **Post-conditions** | `POST-1`: Product moderation flag updated; `ProductHideAuditAction` (`HIDE` or `UNHIDE`) persisted with admin ID and reason.<br>`POST-2`: Hidden products immediately disappear from storefront, search, and recommendations. |
| **Normal Flow** | 1. Admin submits moderation reason to `POST /api/v1/admin/products/{productId}/hide` `[see 1-AF]`.<br>2. System marks product individually hidden, inserts `HIDE` audit record, emits product status event, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Unhide Product** — Admin calls `POST /api/v1/admin/products/{productId}/unhide` with reason; system removes hidden flag, logs `UNHIDE` audit entry, and restores visibility. |
| **Exceptions** | `1-EF`: **Missing Moderation Reason** — Returns `400 Bad Request`.<br>`2-EF`: **Product Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Trust & Safety enforcement. |
| **Business Rules** | `BR-1`: Seller cannot unilaterally unhide an admin-hidden product (`INDIVIDUALLY_HIDDEN`).<br>`BR-2`: Every action writes an immutable `ProductHideAuditAction` row. |
| **Other Information** | Controller: `ProductModerationController` (`/api/v1/admin/products/{productId}/hide|unhide`). |
| **Assumptions** | `AS-1`: Sellers see moderation reason in Seller Center to remediate violations. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[POST /admin/products/id/hide or /unhide]
    end
    subgraph Catalog["catalog-service"]
        C1[Toggle Hidden Flag + Insert ProductHideAudit + Emit Event]
    end
    A1 --> C1
```

---

### UC-CAT-20 – Upload & Delete Media Assets (Product Images, Avatar, KYC Docs)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-20` – Upload & Delete Media Assets (Product Images, Avatar, KYC Docs) |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | MinIO / S3 (`nexus-product-images`), `catalog-service` |
| **Trigger** | User uploads product gallery photos, an account avatar, or Seller KYC identification documents, or deletes obsolete media. |
| **Description** | Validates uploaded images strictly by file size (`<= 5MB`), count (`<= 8 files/request`), and binary magic bytes (`JPEG`, `PNG`, `WEBP`), stores objects in MinIO S3 (`nexus-product-images`), and manages lifecycle cleanup (including a cap of 3 retained KYC objects per user). |
| **Preconditions** | `PRE-1`: User is authenticated (`ROLE_SELLER` for product images; any authenticated user for avatar & KYC docs). |
| **Post-conditions** | `POST-1`: Validated objects stored in MinIO S3 and public/canonical URLs returned.<br>`POST-2`: Deleted or superseded objects are purged from S3 storage. |
| **Normal Flow** | 1. Client posts `multipart/form-data` to `POST /api/v1/media/images` (1–8 images), `POST /api/v1/media/avatar`, or `POST /api/v1/media/kyc-documents` `[see 1-AF]`.<br>2. `MediaServiceImpl` inspects binary magic bytes (`JPEG`, `PNG`, `WEBP`), checks size `<= 5MB` (`5,242,880 bytes`) and display name `<= 120 chars`.<br>3. System uploads to MinIO bucket `nexus-product-images`, enforces `MAX_RETAINED_KYC_OBJECTS = 3` (cleaning older KYC objects if exceeded), persists metadata, and returns URLs/IDs. |
| **Alternative Flows** | `1-AF`: **Delete Media** — User calls `DELETE /api/v1/media/images/{id}` or `DELETE /api/v1/media/kyc-documents`; system verifies ownership and removes object from MinIO + DB. |
| **Exceptions** | `1-EF`: **File > 5MB or > 8 Files** — Returns `400/413 Payload Too Large`.<br>`2-EF`: **Forged MIME / Unsupported Type** — Magic-byte check fails with `400/415`.<br>`3-EF`: **MinIO Unavailable** — Returns `503 Service Unavailable`. |
| **Priority** | High |
| **Frequency of Use** | High — Used across product publishing, profiles, and KYC. |
| **Business Rules** | `BR-1`: `MAX_FILES_PER_REQUEST = 8`, `MAX_FILE_SIZE_BYTES = 5MB`, `MAX_DISPLAY_NAME_LENGTH = 120`, `MAX_RETAINED_KYC_OBJECTS = 3`.<br>`BR-2`: Allowed image types verified by magic bytes: `JPEG`, `PNG`, `WEBP`. |
| **Other Information** | Controller: `MediaController` (`/api/v1/media/**`). Bucket: `nexus-product-images`. |
| **Assumptions** | `AS-1`: Outer Spring multipart cap stays at 10MB solely to allow private CV uploads (`UC-CAT-21`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Authenticated User"]
        U1[Upload Multipart Image/Avatar/KYC]
    end
    subgraph Catalog["catalog-service + MinIO"]
        C1{Size <= 5MB & Count <= 8 & Magic Bytes Valid?}
        C2[PutObject to nexus-product-images + Prune >3 KYC -> Return URL]
        C3[Return 400/413/415]
    end
    U1 --> C1
    C1 -->|Yes| C2
    C1 -->|No| C3
```

---

### UC-CAT-21 – Jobs Vertical: Submit, Withdraw & Manage Job Applications with Private CV

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-21` – Jobs Vertical: Submit, Withdraw & Manage Job Applications with Private CV |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer (Job Candidate) / Seller (Employer) |
| **Secondary Actors** | MinIO (`nexus-private-cvs`), `catalog-service`, `notification-service` |
| **Trigger** | A candidate applies to a `JOBS` domain listing with a private PDF/DOCX CV, or an Employer reviews and updates applicant statuses. |
| **Description** | End-to-end recruitment workflow built on the `JOBS` catalog vertical, featuring isolated private CV storage (`nexus-private-cvs`, up to 10MB PDF/DOCX), candidate withdrawal, and employer hiring stage management (`PENDING → REVIEWING → SHORTLISTED → ACCEPTED | REJECTED`). |
| **Preconditions** | `PRE-1`: Target product has `ProductDomainType.JOBS` and is `ACTIVE`/`VISIBLE`.<br>`PRE-2`: Candidate is authenticated (`ROLE_BUYER`/`ROLE_SELLER` other than employer); Employer owns the job listing. |
| **Post-conditions** | `POST-1`: CV stored privately in `nexus-private-cvs` (`CvFileStatus`: `UPLOADED → ATTACHED`).<br>`POST-2`: Application status transitions persisted and visible only to candidate and listing employer. |
| **Normal Flow** | 1. Candidate uploads CV (`PDF` or `DOCX`, max 10MB) via `POST /api/v1/job-applications/cv/upload`; system stores object in private bucket `nexus-private-cvs` and returns `cvFileId`.<br>2. Candidate submits application (`cvFileId`, cover note, contact details) via `POST /api/v1/products/{productId}/apply`; status initialized to `PENDING` and CV transitions to `ATTACHED`.<br>3. Candidate tracks applications (`GET /api/v1/job-applications/me`, `GET /{applicationId}`) or withdraws (`PATCH /{applicationId}/withdraw` → `WITHDRAWN`) `[see 1-AF]`.<br>4. Employer lists applicants (`GET /api/v1/seller/products/{productId}/job-applications`), downloads private CV securely (`GET /api/v1/job-applications/{applicationId}/cv` or `/cv/{cvFileId}`), and advances status (`PATCH /api/v1/seller/job-applications/{applicationId}/status`: `REVIEWING`, `SHORTLISTED`, `ACCEPTED`, `REJECTED`). |
| **Alternative Flows** | `1-AF`: **Candidate Withdraws Application** — Transitions status to `WITHDRAWN` before final decision. |
| **Exceptions** | `1-EF`: **Invalid CV Format / > 10MB** — Rejects non-PDF/DOCX with `400/415`.<br>`2-EF`: **Unauthorized CV Download** — Any user other than the candidate or owning employer receives `403 Forbidden`.<br>`3-EF`: **Duplicate Application or Non-JOBS Product** — Returns `409/400`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Specialized vertical workflow. |
| **Business Rules** | `BR-1`: `CvDocumentType` ∈ `{PDF, DOCX}`, max 10MB, stored strictly in private bucket `nexus-private-cvs`.<br>`BR-2`: `JobApplicationStatus` ∈ `{PENDING, REVIEWING, SHORTLISTED, REJECTED, ACCEPTED, WITHDRAWN}`. |
| **Other Information** | Controllers: `JobApplicationController`, `SellerJobApplicationController`. |
| **Assumptions** | `AS-1`: Private CV bucket denies unauthenticated public reads; all downloads proxy through authorized endpoints. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Candidate["Buyer (Candidate)"]
        B1[Upload PDF/DOCX CV 10MB] --> B2[POST /products/id/apply]
        B2 --> B3[Track or Withdraw Application]
    end
    subgraph Catalog["catalog-service + Private S3"]
        C1[Store in nexus-private-cvs]
        C2[Create PENDING Application & Attach CV]
        C3[Authorize Download & Update Stage]
    end
    subgraph Employer["Seller (Employer)"]
        S1[List Applicants & Download CV] --> S2[PATCH Status REVIEWING/SHORTLISTED/ACCEPTED/REJECTED]
    end
    B1 --> C1 --> B2 --> C2 --> S1 --> C3 --> S2
```

---

### UC-CAT-22 – Private Sales Vertical: Concierge Inquiry Lifecycle

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-22` – Private Sales Vertical: Concierge Inquiry Lifecycle |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller (Private Sales Concierge) |
| **Secondary Actors** | `catalog-service`, `notification-service` |
| **Trigger** | A high-value Buyer submits a discreet concierge consultation request for a `PRIVATE_SALES` listing (luxury, collectibles, off-market assets). |
| **Description** | Manages white-glove private sales inquiries with unique tracking codes (`PRV-INQ-*`), preferred contact channel selection, Buyer cancellation, and Seller concierge pipeline tracking (`NEW → CONTACTED → CONSULTATION_SCHEDULED → CLOSED | CANCELLED`). |
| **Preconditions** | `PRE-1`: Product has `ProductDomainType.PRIVATE_SALES` and is visible.<br>`PRE-2`: Caller is authenticated. |
| **Post-conditions** | `POST-1`: Inquiry persisted with unique code `PRV-INQ-{10chars}` and status `NEW`.<br>`POST-2`: Seller status updates advance concierge pipeline with audit timestamps. |
| **Normal Flow** | 1. Buyer submits preferred contact method (`PHONE`, `EMAIL`, `WHATSAPP_SIGNAL`, `PRIVATE_CONCIERGE_CALL`, `IN_PERSON`), message, and schedule preference to `POST /api/v1/products/{productId}/concierge-requests`.<br>2. System generates unique `PRV-INQ-*` code, saves request (`NEW`), and notifies Seller.<br>3. Buyer views requests (`GET /api/v1/concierge-requests/me`, `GET /{requestId}`) or cancels (`PATCH /{requestId}/cancel` → `CANCELLED`) `[see 1-AF]`.<br>4. Seller lists incoming inquiries (`GET /api/v1/seller/products/{productId}/concierge-requests`) and updates stage (`PATCH /api/v1/seller/concierge-requests/{requestId}/status`: `CONTACTED`, `CONSULTATION_SCHEDULED`, `CLOSED`, `CANCELLED`). |
| **Alternative Flows** | `1-AF`: **Buyer Cancels Request** — Cancels before `CLOSED`. |
| **Exceptions** | `1-EF`: **Invalid Contact Method or Non-PRIVATE_SALES Listing** — Returns `400 Bad Request`.<br>`2-EF`: **Cross-User Access** — Returns `403 Forbidden`. |
| **Priority** | Low |
| **Frequency of Use** | Low — High-ticket luxury concierge vertical. |
| **Business Rules** | `BR-1`: `ALLOWED_CONTACT_METHODS` = `{PHONE, EMAIL, WHATSAPP_SIGNAL, PRIVATE_CONCIERGE_CALL, IN_PERSON}`.<br>`BR-2`: `ConciergeRequestStatus` ∈ `{NEW, CONTACTED, CONSULTATION_SCHEDULED, CLOSED, CANCELLED}`. |
| **Other Information** | Controllers: `PrivateConciergeController`, `SellerPrivateConciergeController`. |
| **Assumptions** | `AS-1`: Off-platform negotiations are coordinated using the chosen concierge channel. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Submit Concierge Request] --> B2[Track PRV-INQ-* or Cancel]
    end
    subgraph Catalog["catalog-service"]
        C1[Generate PRV-INQ-* & Persist NEW]
    end
    subgraph Seller["Seller"]
        S1[Review Inquiries & Update Status]
    end
    B1 --> C1 --> S1 --> B2
```

---

### UC-CAT-23 – AI Shopping Assistant & Synchronized User Interest Profile

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-CAT-23` – AI Shopping Assistant & Synchronized User Interest Profile |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Guest / Buyer |
| **Secondary Actors** | Google Gemini 2.5 Flash API, `catalog-service` (Search & Interest Profile DB) |
| **Trigger** | User opens the AI Shopping Assistant widget on the storefront and enters a natural-language shopping request (e.g., *"tìm laptop dưới 20 triệu cho lập trình"*). |
| **Description** | Conversational product discovery engine powered by Google Gemini 2.5 Flash (`gemini-2.5-flash`, `6000ms` timeout) with an automatic deterministic Rule-Engine fallback (`FALLBACK_RULE_ENGINE`), returning clarifying questions (`ASK_CLARIFICATION`) or ranked active catalog matches (`SEARCH` / `SEARCH_WITH_RANKING`), plus cross-device session & interest profile synchronization for authenticated users. |
| **Preconditions** | `PRE-1`: Message length is `1..500` characters.<br>`PRE-2`: Client has not exceeded `30 requests/minute`. |
| **Post-conditions** | `POST-1`: Assistant returns structured action, natural-language reply, extracted requirement state, and matched visible products.<br>`POST-2`: For authenticated users (with policy consent), conversation sessions and `user_interest_profiles` persist in `catalog_svc`. |
| **Normal Flow** | 1. Authenticated user's widget syncs existing chat sessions and interest profile via `GET /api/v1/search/ai/state` `[see 1-AF]`.<br>2. User sends message, conversation context, and current requirement state to `POST /api/v1/search/ai/assistant`.<br>3. `AiShoppingAssistantServiceImpl` enforces `RATE_LIMIT_PER_MINUTE = 30` and `MAX_MESSAGE_LENGTH = 500`, then calls Gemini 2.5 Flash (`6000ms` timeout) `[see 2-AF]`.<br>4. Engine classifies intent into `ASK_CLARIFICATION`, `SEARCH`, or `SEARCH_WITH_RANKING`, executes live visible product search against `catalog_svc`, ranks results against extracted budget/specs/category, and returns structured recommendations.<br>5. Frontend persists updated sessions/preferences to `POST /api/v1/search/ai/state` (or deletes a specific session via `DELETE /api/v1/search/ai/sessions/{sessionId}`). |
| **Alternative Flows** | `1-AF`: **Guest Session** — Unauthenticated Guests use the AI Assistant freely via `POST /api/v1/search/ai/assistant` with local browser session persistence (server `/ai/state` sync applies when authenticated).<br>`2-AF`: **Gemini Unavailable / Timeout / Unconfigured Key** — System transparently falls back to `PROVIDER_FALLBACK = FALLBACK_RULE_ENGINE`, parsing budget/keywords/category deterministically so recommendations still succeed. |
| **Exceptions** | `1-EF`: **Message > 500 Characters or Blank** — Returns `400 Bad Request`.<br>`2-EF`: **Rate Limit Exceeded (> 30 req/min)** — Returns `429 Too Many Requests`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Interactive shopping discovery across storefront pages. |
| **Business Rules** | `BR-1`: `MAX_MESSAGE_LENGTH = 500`, `RATE_LIMIT_PER_MINUTE = 30`, `GEMINI_TIMEOUT_MS = 6000`.<br>`BR-2`: AI Assistant only recommends live products with `EffectiveProductVisibilityReason == VISIBLE` (never hallucinated SKUs).<br>`BR-3`: Providers: `GEMINI` (primary) and `FALLBACK_RULE_ENGINE` (automatic resilient fallback). |
| **Other Information** | Endpoints: `POST /api/v1/search/ai/assistant`, `GET /api/v1/search/ai/state`, `POST /api/v1/search/ai/state`, `DELETE /api/v1/search/ai/sessions/{sessionId}`. |
| **Assumptions** | `AS-1`: Interest profile sync respects user privacy/consent toggles in the widget. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Guest / Buyer"]
        U1[Send Shopping Query <= 500 chars] --> U2[View Clarifying Question or Ranked Products]
        U2 --> U3[Sync / Delete Session State]
    end
    subgraph Catalog["catalog-service"]
        C1{Rate <= 30/min & Valid?}
        C2[Call Gemini 2.5 Flash 6s Timeout]
        C3{Gemini OK?}
        C4[Execute FALLBACK_RULE_ENGINE]
        C5[Search VISIBLE Products & Rank]
        C6[Persist /ai/state for Authenticated User]
    end
    U1 --> C1
    C1 -->|Yes| C2 --> C3
    C3 -->|Yes| C5 --> U2
    C3 -->|No| C4 --> C5
    U3 --> C6
```
