# CODING RULES – Project Nexus (E-Commerce & Auction)

> These rules are derived from SRS v1.0 of Project Nexus. All code (written by humans or AI) must comply.
> Levels: **MUST** = mandatory, **SHOULD** = recommended, **MUST NOT** = forbidden.
> Items marked `[TODO]` must be filled in by the team according to the actual tech stack (the SRS does not specify language/framework).

---

## 0. Tech Stack (fill in per project)

- Language / framework: Java 21, Spring Boot 3.2
- Database (one DB per service): PostgreSQL (Flyway for migrations)
- Message broker: Kafka
- Cache (bidding, search): Redis
- Secret manager: Vault or a cloud-managed secrets service

---

## 1. Architecture & Service Boundaries

The system consists of the following services, each being a bounded context:

| Service | Scope |
|---|---|
| User Service | IAM (user, role, privilege), Reputation |
| Notification Service | Event logs, health check, notification |
| Catalog Service | Product, Category, Search & Discovery |
| Commerce Service | Cart, Checkout & Payment, Order |
| Auction Service | Auction management, Bidding, Settlement |
| Fulfillment Service | Inventory/Warehouse, Shipping & Logistics |

**MUST**
- Every service has a clearly defined owner (a team or an individual).
- Every service fully owns its data and exposes it only through **APIs or events**.
- Follow Clean Architecture + DDD: separate `domain` / `application` / `infrastructure` / `interface`. The domain layer must not depend on frameworks, DB, or HTTP.
- Services are **stateless** and support horizontal scaling. No in-memory state, except temporary caching or bidding optimization mechanisms.
- 
**MUST NOT**
- Access databases owned by other services.
- Share schemas/tables between services.
- Import domain code directly from another service (use contracts only: OpenAPI / event schemas).

---

## 2. API & Contracts

**MUST**
- Use RESTful design with versioning in the path: `/api/v1/...`, `/api/v2/...`.
- Maintain backward compatibility within a version. Breaking changes → new version.
- Every service provides an **OpenAPI (Swagger)** specification covering endpoints, request/response formats, and error responses. Update the spec in the same PR that changes the API.
- Any change to an inter-service contract (API or event schema) must be **reviewed and approved before** merging.
- Every endpoint must check **privileges** (RBAC), e.g. `PRODUCT.CREATE`, `AUCTION.BID`, `ORDER.REFUND`. Use the exact privilege names from SRS section 2.7; do not invent new ones.
- Use a single, consistent error response format (code, message, traceId). Never expose stack traces or internal details.

**Idempotency (MUST)** for critical APIs:
- Order creation, bid placement, payment callbacks, refunds, inventory operations.
- Use an `Idempotency-Key` (or an equivalent business key); store the result and return the original result on repeated calls.
- Payment callback idempotency window: `PAYMENT_IDEMPOTENCY_WINDOW_MINUTES` (default 60).

---

## 3. Configuration & Secrets

**MUST NOT** hardcode: API keys, DB credentials, access tokens, secrets, environment-specific URLs.

**MUST**
- Non-sensitive config → environment variables. Secrets → Vault / cloud secret manager.
- Separate configuration for DEV / STAGING / PROD (`SYSTEM_ENV`).
- All business thresholds come from the **configuration list** (SRS 2.6); never use magic numbers in code. Examples:
  - `MAX_LOGIN_ATTEMPTS`, `SESSION_TIMEOUT_MINUTES`, `ACCESS_TOKEN_EXPIRY_MINUTES`
  - `CART_EXPIRATION_DAYS`, `CHECKOUT_TIMEOUT_MINUTES`, `PAYMENT_RETRY_LIMIT`
  - `ANTI_SNIPING_EXTENSION_MINUTES`, `AUCTION_PAYMENT_DEADLINE_HOURS`, `DEFAULT_BID_INCREMENT`
  - `INVENTORY_RESERVATION_TIMEOUT_MINUTES`, `ALLOW_OVERSELL`, `MIN_REPUTATION_TO_BID`
- Toggle features with feature flags: `FEATURE_AUCTION_ENABLED`, `FEATURE_MULTI_WAREHOUSE_ENABLED`, `FEATURE_SMS_NOTIFICATION_ENABLED`, `FEATURE_REPUTATION_ENFORCEMENT`.
- Default system timezone is **UTC**. Store timestamps in UTC; convert only at display time.
- Never commit real `.env` files. Commit only `.env.example`.

---

## 4. Security & Compliance

**MUST**
- Authenticate with OAuth 2.0 + JWT; tokens must have expiry and support refresh tokens.
- Enforce RBAC on every operation, server-side; never trust the client.
- Use HTTPS/TLS for all traffic; mTLS may be used between services.
- Passwords: hash securely (bcrypt/argon2) and follow `PASSWORD_POLICY`. Encrypt sensitive data at rest (passwords, payment references).
- Validate and sanitize all input at system boundaries; use parameterized queries (prevent SQL injection).
- Lock accounts after `MAX_LOGIN_ATTEMPTS` failed logins.

**MUST NOT**
- Store card numbers or CVV. The Payment Service must not store sensitive card data (minimum PCI-DSS compliance).
- Log passwords, tokens, card numbers, identity numbers, or unmasked personal data. Payment logs may contain only masked or non-sensitive data.

---

## 5. Data & Consistency

**MUST**
- **Strong consistency** for orders, payments, and auction results.
- Eventual consistency only for non-critical components: notifications, search indexing, reporting.
- Model status changes with explicit state machines and reject invalid transitions (order, auction, shipment, inventory reservation).
- Orders store a **snapshot** of product and pricing information at creation time.
- Use transactions for multi-table writes within a single service. Cross-service communication uses events + saga/outbox, not distributed transactions.
- Use the **outbox pattern** (or equivalent) so DB writes and event publishing never diverge.
- Soft delete users (`USER_SOFT_DELETE=true`). Do not delete products that have orders (`ALLOW_PRODUCT_DELETE_WITH_ORDER=false`) or categories that still contain products (`ALLOW_CATEGORY_DELETE_WITH_PRODUCT=false`).

**Retention**
- Orders ≥ 5 years, auction history ≥ 3 years, system logs ≥ 90 days.
- Audit logs are **immutable** (append-only, no update/delete). Record: login, order processing, payment, auction results, auction cancellation (auction id, time, actor).

---

## 6. Key Business Rules

### 6.1 Catalog
- Product statuses: `DRAFT`, `ACTIVE`, `INACTIVE`. At most `MAX_PRODUCT_IMAGES` images per product.
- Category hierarchy depth is limited to `CATEGORY_MAX_LEVEL` (3).

### 6.2 Cart & Checkout
- Each user has at most `MAX_ACTIVE_CART_PER_USER` active cart. Carts expire after `CART_EXPIRATION_DAYS`.
- Support guest carts and merge on login (`CART_MERGE_ON_LOGIN`).
- Checkout **recalculates prices** (`CHECKOUT_PRICE_REVALIDATION`) and times out after `CHECKOUT_TIMEOUT_MINUTES`.

### 6.3 Payment & Order
- On payment gateway timeout, retry up to 3 times (`PAYMENT_RETRY_LIMIT`) and provide a manual reconciliation path.
- Successful payment → order `PAID`. Failed payment → the order must **not** be marked paid.
- Auction orders may only be created from **valid, completed** auction results.
- Failures in non-critical services (e.g. Notification) **must not** cause order processing to fail.

### 6.4 Auction & Bidding (critical path)
- Only one active auction per product.
- Auction configuration may only be edited **before it starts**.
- Validate on bid: auction is active, bid ≥ current price + bid increment, bidder is eligible (reputation ≥ `MIN_REPUTATION_TO_BID`).
- Bid placement must be **atomic**; handle concurrency with optimistic locking + in-memory cache. Valid bids must never be lost, even on service restart.
- Anti-sniping: a bid placed near the end extends the auction by `ANTI_SNIPING_EXTENSION_MINUTES`.
- Emit `BidPlaced` and `Outbid` events. Persist bid history (bidder, amount, time).
- Once an auction is `CANCELLED`, block bidding and settlement.
- Settlement must be idempotent: determine winner → create order → apply payment deadline `AUCTION_PAYMENT_DEADLINE_HOURS` → on expiry emit `AuctionPaymentTimeout` and apply penalty `PAYMENT_TIMEOUT_PENALTY_SCORE`.

### 6.5 Inventory & Shipping
- **No overselling** by default (`ALLOW_OVERSELL=false`).
- Inventory lifecycle: check → reserve → commit or release; reservations expire after `INVENTORY_RESERVATION_TIMEOUT_MINUTES` (emit `InventoryReservationExpired`).
- Record every stock change in the **inventory ledger**; inventory operations must be idempotent.
- Carrier API calls use timeout `SHIPPING_API_TIMEOUT_MS` and retry at most `SHIPPING_RETRY_LIMIT` times. Supported carriers: GHN, GHTK.

---

## 7. Event-Driven Design

**MUST**
- Event names follow SRS 2.8, `PascalCase` past tense: `OrderCreated`, `AuctionWon`, `InventoryReserved`, `ShipmentDelivered`, etc.
- Every event has a versioned schema including `eventId`, `eventType`, `occurredAt` (UTC), `traceId`, and payload.
- Consumers must be **idempotent** (deduplicate by `eventId`), with retries and a dead-letter queue.
- When the message broker is unavailable, emit `MessageBrokerUnavailable` / `MessageBrokerRecovered` and never lose business data.
- Adding a new event requires updating the Event Message Table in the SRS/documentation.

---

## 8. Performance (SLA)

| Function | Target |
|---|---|
| Login / authentication | ≤ 500 ms |
| Product search | ≤ 800 ms |
| Add to cart | ≤ 500 ms |
| Order creation | ≤ 1.5 s |
| Auction bid placement | ≤ 300 ms |
| Notification delivery | ≤ 1 s (async) |

Minimum throughput: Catalog ≥ 1,000 req/s, Commerce ≥ 500 req/s, Bidding ≥ 3,000 bids/min, Notification ≥ 10,000 msg/min.

**MUST**
- Do not perform heavy synchronous work on the bid path (send notifications, write reports → async).
- Avoid N+1 queries; index frequently queried columns; paginate every list API.
- For the bid path, benchmark before optimizing.

---

## 9. Observability

**MUST**
- Centralized logging in a standard format: `timestamp`, `traceId`, masked user id, level (`INFO` / `WARN` / `ERROR`). Prefer structured (JSON) logs.
- Metrics: request rate, error rate, latency p95/p99.
- Distributed tracing across API Gateway → services → external systems. **Mandatory** for checkout and auction settlement.
- Propagate `traceId` through every request and event.
- Provide health check endpoints; emit `SystemHealthCheckFailed` / `SystemHealthCheckRecovered` on state changes.
- Alert when error rate > 1% or latency breaches the SLA.

---

## 10. Coding Convention (Team 7)

**1. General**
- Use clear, descriptive names.
- Keep classes/functions focused on one responsibility.
- Avoid hardcoded secrets and environment-specific values.
- Prefer small PRs and readable diffs.
- Format code before committing.

**2. Backend — Spring Boot**
- Package convention: `controller`, `service`, `repository`, `entity`, `dto/request`, `dto/response`, `mapper`, `exception`, `config`, `security`.
- Naming: `UserController`, `UserService`, `UserRepository`, `UserEntity`, `UserDto`, `CreateUserRequest`, `UserResponse`.
- REST paths use `/api/v1/...` and plural resources.
- Use Bean Validation for request validation.
- Centralize exception handling.
- Use structured logging; do not use `System.out.println`.
- Transactions belong at the service/business boundary where consistency is required.

**3. Frontend — React**
- Use PascalCase for React components: `ProductCard.tsx`.
- Use camelCase for variables/functions: `fetchProducts()`.
- Keep API calls in service/API modules, not scattered through UI components.
- Separate reusable components from page-level components.
- Centralize loading, error and authentication handling.

**4. API Convention**
- List: `GET /api/v1/products`
- Detail: `GET /api/v1/products/{id}`
- Create: `POST /api/v1/products`
- Update: `PUT /api/v1/products/{id}`
- Partial update: `PATCH /api/v1/products/{id}/status`
- Delete: `DELETE /api/v1/products/{id}`

**5. Response Convention**
- Success: `{ "success": true, "data": ..., "message": ... }`
- Error: `{ "success": false, "error": { "code": ..., "message": ... } }`
- Use stable business error codes such as `PRODUCT_NOT_FOUND`, `INVALID_REQUEST`, `UNAUTHORIZED`.

**6. Logging**
- `DEBUG`: Developer troubleshooting; avoid noisy production logs.
- `INFO`: Normal business/system milestones.
- `WARN`: Recoverable abnormal situations.
- `ERROR`: Failed operation requiring investigation.
- `TRACE`: Very detailed diagnostics; normally development only.

**7. Database Convention**
- Each microservice owns its database/schema according to the architecture.
- Never query another service's tables directly.
- Use migrations for schema changes.
- Use explicit foreign keys only within the service boundary; cross-service references use IDs/contracts, not cross-database joins.

**8. Event Convention**
- Event names: `UserRegistered`, `ProductCreated`, `OrderCreated`, `OrderPaid`, `BidPlaced`, `Outbid`, `AuctionEnded`, `AuctionSettled`, `InventoryReserved`, `InventoryCommitted`, `ShipmentCreated`, `ShipmentDelivered`.
- Payload should include `eventId`, `eventType`, `timestamp`, `source`, `version` and `data`.
- Consumers should be idempotent where duplicate delivery is possible.

**9. Definition of Done**
- Code complete
- Unit/integration tests appropriate to the task
- API documented
- Validation and error handling
- Logging
- No hardcoded secrets
- Self-review
- PR reviewed and merged
- Feature tested end-to-end when applicable

---

## 11. Git & Pull Request Convention (Team 7)

**1. Branches**
- `dev` = release/stable only
- `develop` = integration branch
- **Branch Naming Prefix (Leader rule):** Bắt buộc thêm tiền tố `BE-` hoặc `FE-` ở phía trước tên branch:
  - Format: `BE-<ServiceName>-<FeatureName>` hoặc `FE-<ServiceName>-<FeatureName>`
  - Ví dụ: `BE-User_Service-Login`, `FE-User_Service-Login`, `BE-Auction_Service-Bidding`
- `feature/*` = new feature
- `fix/*` = normal bug fix
- `hotfix/*` = urgent production/release fix

**2. Commit Convention**
- Format: `type(scope): message`
- `feat`: `feat(cart): add item to cart`
- `fix`: `fix(auth): handle expired token`
- `refactor`: `refactor(catalog): simplify search mapper`
- `test`: `test(auction): add concurrent bid test`
- `docs`: `docs(api): update product endpoints`
- `chore`: `chore(build): update dependencies`

**3. Pull Request**
- One PR should represent one coherent change.
- PR title follows the same scope convention.
- Link the Jira/Trello task.
- Explain implementation and testing.
- Add screenshots for UI changes.
- At least one teammate reviews before merge.
- Resolve review comments before merge.
- A PR that changes multiple unrelated domains should be split.

**4. Merge**
- Feature → `develop` via PR.
- `develop` → `main` only for release/demo.
- Resolve conflicts on the feature branch before requesting final review.
- Do not rewrite shared branch history.

---

## 12. Deployment & Operations

**MUST**
- Package with Docker; runnable on Kubernetes or equivalent.
- Automated CI/CD: build → test → deploy. Zero-downtime deployments (rolling or blue-green).
- Database migrations must be backward compatible with the running version (expand → migrate → contract).
- Daily DB backups; **RTO ≤ 4 hours**, **RPO ≤ 15 minutes**.
- Availability targets: Core Platform 99.9%, Auction Service 99.5%.

---

## 13. Guidelines for AI Coding Assistants

1. **Read the SRS before coding**: identify the relevant section (e.g. 3.5.2 for bidding) and follow its business rules exactly.
2. **Do not invent**: privileges, events, and config keys must come from the SRS (sections 2.6, 2.7, 2.8). If a new one is needed, state the proposal explicitly instead of silently adding it.
3. **Do not cross service boundaries**: never write code that accesses another service's DB; always use APIs or events.
4. **For every important write feature**, ask: is it idempotent? Is there an audit log? Does it emit an event? Is it tested?
5. **Ambiguous requirements or conflicting SRS** → ask; do not guess.
6. When modifying code: keep changes small, do not refactor outside the requested scope, and do not change public contracts unless asked.
7. Before finishing, self-check against the checklist below.

---

## 14. Pre-Merge Checklist

- [ ] No secrets/hardcoded values; business thresholds come from config
- [ ] Endpoints check privileges using the exact names from the SRS
- [ ] Critical APIs are idempotent; repeated-call tests exist
- [ ] No access to other services' databases
- [ ] OpenAPI / event schemas updated (and approved if a contract changed)
- [ ] Audit logs exist for important actions; logs contain no sensitive data
- [ ] `traceId` in logs and events; metrics/tracing for critical flows
- [ ] Test coverage ≥ 70%; main flows have integration tests
- [ ] Migrations are safe and backward compatible
- [ ] CI is green (build, test, lint)
