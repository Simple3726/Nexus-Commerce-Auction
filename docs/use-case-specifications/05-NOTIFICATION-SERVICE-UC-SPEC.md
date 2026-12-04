# NEXUS NOTIFICATION & REAL-TIME CHAT SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-05-NOTIFICATION` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `Nexus Notification Service Use Case Specification v1.0 (13 Oct 2026)` |
| **Service Scope** | `services/notification-service` (Port `8085`, Schema `notification_svc`, 7 REST Controllers, 16 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision & Traceability Summary (v1.0 Oct 2026 → v2.0 Nov 2026 As-Built)

Major architectural shifts from v1.0 have been fully reconciled (Message Broker replaced by **Transactional Outbox + Internal HTTP**, Gmail API replaced by **Gmail SMTP + Thymeleaf + throttling**, raw JWT WebSocket auth replaced by **60s single-use `WsTicket`**, **Security P0 OTP redaction** from In-App feed, deletion endpoints added) and the entire **Real-Time Chat Module (`UC-NS-17` – `UC-NS-20`)** has been newly specified.

| Old UC ID (v1.0) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-NS-01` (Capture System Event Log) | **Revised** | `UC-NS-01` | Implemented via `POST /api/v1/internal/events` (`X-Internal-Token`), deduplicated via `inbox_event`, scrubbing `SENSITIVE_PAYLOAD_KEYS` (OTPs/secrets). |
| `UC-NS-02` & `UC-NS-03` (View Event Log List/Detail) | **Revised** | `UC-NS-02` | Admin System Event Logs are served via `user-service` (`GET /api/v1/admin/event-logs`, `UC-US-35`) while `notification_svc.inbox_event` stores ingestion deduplication records. |
| `UC-NS-04` & `UC-NS-05` (Monitor/View Broker Health) | **Replaced** | `UC-NS-04` | No external RabbitMQ/Kafka broker exists (ADR-0001). Replaced by Spring Boot Actuator (`/actuator/health`, `/actuator/prometheus`), `EmailRetryWorker`, and `chat_outbox_events` health monitoring. |
| `UC-NS-06` (Sync User Contact Info) | **Revised** | `UC-NS-06` | Pulls authoritative contact via `user-service` `GET /api/v1/internal/users/{userId}/contact` and updates on `user.profile_updated.v1`. |
| `UC-NS-07` & `UC-NS-08` (Default & Manage Preferences) | **Consolidated** | `UC-NS-07` | `GET /api/v1/notifications/preferences` & `PUT /api/v1/notifications/preferences`; enforces 5 `MANDATORY_TYPES` (`ORDER_CREATED`, `ORDER_PAID`, `ORDER_CANCELLED`, `PASSWORD_RESET`, `PASSWORD_CHANGED`). |
| `UC-NS-09` (Transform Event to Notification) | **Revised** | `UC-NS-09` | Expanded to **35 `NotificationType` values** across 4 `NotificationAudience` targets (`BUYER`, `SELLER`, `ADMIN`, `SYSTEM`) and 3 `ChannelType`s (`EMAIL`, `PUSH`, `IN_APP`); strictly enforces OTP Email-Only policy (`SCRUM-235`). |
| `UC-NS-10` (Send Email — Gmail API) | **Revised** | `UC-NS-10` | Replaced Gmail API with **Gmail SMTP** (`smtp.gmail.com:587`, STARTTLS) + Thymeleaf HTML templates + rate throttling (`max-concurrent-sends=1`, `min-send-interval-ms=250`). |
| `UC-NS-11` (Send WebSocket Notification) | **Revised** | `UC-NS-11` | STOMP push to `/user/queue/notifications`, `/user/queue/orders`, `/topic/admin/notifications`, `/topic/admin/orders`. |
| `UC-NS-12` (Retry Failed Delivery) | **Revised** | `UC-NS-12` | `EmailRetryWorker` polls every `10,000 ms` (batch `10`), preserving Thymeleaf HTML template metadata (`SCRUM-241`); `ChatOutbox` retries up to `10` times with `30s` lease. |
| `UC-NS-13` & `UC-NS-14` (View History & Activity Log) | **Revised** | `UC-NS-13` | `GET /api/v1/notifications`, `GET /unread-count`, PLUS **newly supported deletion**: `DELETE /api/v1/notifications/read` and `DELETE /api/v1/notifications/{id}` (old spec forbade deleting notifications). |
| `UC-NS-15` (Establish WS Connection & Sync) | **Revised** | `UC-NS-15` | Uses **single-use 60-second `WsTicket`** (`POST /api/v1/notifications/ws-ticket`); `StompAuthChannelInterceptor` rejects raw Bearer JWT on STOMP CONNECT. |
| `UC-NS-16` (Mark Notification as Read) | **Revised** | `UC-NS-16` | `PATCH /api/v1/notifications/{id}/read` (single) and `PUT /api/v1/notifications/read-all` (bulk). |
| — | **NEW** | `UC-NS-17` | **Real-Time Chat — Open, List & Browse Conversations (`COMMERCE`, `AUCTION`, `COMPLAINT`)**. |
| — | **NEW** | `UC-NS-18` | **Real-Time Chat — Send, Receive & Paginate Messages (`TEXT`, `IMAGE`, `ITEM_SHARE`, `SYSTEM`)**. |
| — | **NEW** | `UC-NS-19` | **Real-Time Chat — Authenticated Private Image Attachments (MinIO `nexus-chat-attachments`, HMAC-SHA256)**. |
| — | **NEW** | `UC-NS-20` | **Real-Time Chat — Read Receipts, Complaint Participants & Dispute Assignment Sync**. |

---

## 2. Revised Notification Use Cases (`UC-NS-01` – `UC-NS-16`)

### UC-NS-01 – Ingest Cross-Service Domain Events via Internal HTTP Endpoint

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-01` – Ingest Cross-Service Domain Events via Internal HTTP Endpoint |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Originating Microservice Outbox Relay (`user`, `catalog`, `commerce`, `auction`, `fulfillment`) |
| **Secondary Actors** | `notification-service` (`EventIngestionServiceImpl`) |
| **Trigger** | An upstream service's Outbox Relay posts a domain event to `POST /api/v1/internal/events`. |
| **Description** | Authenticates internal event delivery via `X-Internal-Token`, deduplicates strictly on `eventId` via `inbox_event`, scrubs sensitive payload keys (`otp`, `otpcode`, `resetcode`, `pin`, `password`, `secret`) before non-email persistence, and routes the event into the multi-channel notification pipeline (`UC-NS-09`). |
| **Preconditions** | `PRE-1`: HTTP header `X-Internal-Token` matches configured internal secret.<br>`PRE-2`: Payload contains valid `eventId`, `eventType`, and target payload fields. |
| **Post-conditions** | `POST-1`: `eventId` persisted in `notification_svc.inbox_event` (preventing duplicate dispatch).<br>`POST-2`: Sensitive OTP/secret keys are scrubbed from any persisted event audit/in-app metadata.<br>`POST-3`: Event handed off to notification transformation (`UC-NS-09`). |
| **Normal Flow** | 1. Upstream Outbox Relay sends JSON event envelope to `POST /api/v1/internal/events` with `X-Internal-Token`.<br>2. `InternalTokenAuthenticationFilter` verifies token.<br>3. `EventIngestionServiceImpl` checks `inbox_event` for `eventId` `[see 1-AF]`.<br>4. System records `inbox_event`, redacts `SENSITIVE_PAYLOAD_KEYS` from stored logs, and invokes notification dispatch (`UC-NS-09`).<br>5. Returns `200 OK` / `202 Accepted`. |
| **Alternative Flows** | `1-AF`: **Duplicate Event ID (At-Least-Once Redelivery)** — Unique constraint detects existing `eventId` and returns `200 OK` idempotently without resending emails or notifications. |
| **Exceptions** | `1-EF`: **Invalid/Missing `X-Internal-Token`** — Returns `401/403`.<br>`2-EF`: **Unsupported/Malformed Event Type** — Logged and returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Receives every notifiable event across all 6 services. |
| **Business Rules** | `BR-1`: `SENSITIVE_PAYLOAD_KEYS` (`otp`, `otpcode`, `resetcode`, `code`, `verificationcode`, `pin`, `password`, `secret`) are never stored in plaintext inside In-App notifications or event logs.<br>`BR-2`: Idempotency enforced on `inbox_event.event_id`. |
| **Other Information** | Endpoint: `POST /api/v1/internal/events`. Replaces Message Broker consumer from v1.0. |
| **Assumptions** | `AS-1`: Upstream Outbox Relays retry non-2xx responses with backoff. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Upstream["Upstream Outbox Relay"]
        U1[POST /api/v1/internal/events + X-Internal-Token]
    end
    subgraph Notif["notification-service"]
        N1{Valid Token?}
        N2{eventId in inbox_event?}
        N3[Insert inbox_event + Redact Sensitive Keys + Trigger UC-NS-09]
        N4[Idempotent 200 OK]
        N5[Return 401/403]
    end
    U1 --> N1
    N1 -->|No| N5
    N1 -->|Yes| N2
    N2 -->|Yes| N4
    N2 -->|No| N3
```

---

### UC-NS-02 – View System Event Logs & Ingestion Audit (Cross-Service)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-02` – View System Event Logs & Ingestion Audit (Consolidates v1.0 `UC-NS-02`, `UC-NS-03`) |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service` (`GET /api/v1/admin/event-logs`), `notification-service` (`inbox_event`) |
| **Trigger** | Administrator audits platform-wide domain events in the Admin Event Logs console. |
| **Description** | Provides paginated visibility into recorded system domain events (type, source, timestamp, sanitized payload) via `user-service`'s consolidated `GET /api/v1/admin/event-logs` endpoint (`UC-US-35`), with sensitive OTP fields masked. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: Filtered read-only event log records returned without exposing OTP/credential secrets. |
| **Normal Flow** | 1. Admin opens Event Logs panel, calling `GET /api/v1/admin/event-logs` with filters (event type, date range, search).<br>2. System returns paginated sanitized event entries for operational troubleshooting. |
| **Alternative Flows** | `1-AF`: **No Matching Events** — Returns empty page `[]`. |
| **Exceptions** | `1-EF`: **Non-Admin Access** — Returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Operational debugging & audit. |
| **Business Rules** | `BR-1`: Event logs are strictly read-only and never expose redacted OTP values. |
| **Other Information** | Served centrally by `AdminAuditLogController` (`GET /api/v1/admin/event-logs`, see `UC-US-35`). |
| **Assumptions** | `AS-1`: Replaces v1.0 standalone notification event-log UI endpoints. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[GET /api/v1/admin/event-logs]
    end
    subgraph Backend["user-service / notification-service"]
        B1[Verify ROLE_ADMIN -> Return Paginated Sanitized Event Logs]
    end
    A1 --> B1
```

---

### UC-NS-04 – Monitor Service Health, SMTP Retry Queue & Chat Outbox

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-04` – Monitor Service Health, SMTP Retry Queue & Chat Outbox (Replaces v1.0 `UC-NS-04`, `UC-NS-05` Broker Health) |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator / Prometheus & Grafana |
| **Secondary Actors** | `notification-service` (Spring Actuator, Redis, PostgreSQL, Gmail SMTP) |
| **Trigger** | Prometheus scrapes `/actuator/prometheus` or Ops checks `/actuator/health`. |
| **Description** | Replaces the obsolete Message Broker health monitor with standardized Spring Boot Actuator readiness/liveness probes covering PostgreSQL, Redis, SMTP connectivity, `EmailRetryWorker` backlog, and `ChatOutbox` relay metrics. |
| **Preconditions** | `PRE-1`: Actuator endpoints are exposed to internal monitoring infrastructure. |
| **Post-conditions** | `POST-1`: Real-time health status (`UP`/`DOWN`) and Micrometer/Prometheus time-series metrics exported. |
| **Normal Flow** | 1. Prometheus/Ops polls `GET /actuator/health` and `GET /actuator/prometheus` on port `8085`.<br>2. Service reports DB pool, Redis, disk, JVM, email delivery latency/failures, and WebSocket active session metrics to Grafana. |
| **Alternative Flows** | `1-AF`: **Degraded SMTP** — Health alerts Ops while `EmailRetryWorker` buffers failed sends safely in PostgreSQL. |
| **Exceptions** | `1-EF`: **DB or Redis Down** — `/actuator/health` reports `DOWN` (`503`). |
| **Priority** | Medium |
| **Frequency of Use** | Very High — Automated scraping every 15–30 seconds. |
| **Business Rules** | `BR-1`: No external message broker health check is required under the Transactional Outbox architecture. |
| **Other Information** | Endpoints: `/actuator/health`, `/actuator/prometheus`. |
| **Assumptions** | `AS-1`: Prometheus and Grafana are deployed via `infra/monitoring/`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Monitor["Prometheus / Grafana / Ops"]
        M1[Scrape /actuator/health & /actuator/prometheus] --> M2[Render Dashboards & Alerts]
    end
    subgraph Notif["notification-service"]
        N1[Check PostgreSQL, Redis, Retry Queue & WS Metrics]
    end
    M1 --> N1 --> M2
```

---

### UC-NS-06 – Resolve & Synchronize User Contact Information

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-06` – Resolve & Synchronize User Contact Information |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | System (`notification-service`) / `user-service` |
| **Secondary Actors** | `user-service` (`GET /api/v1/internal/users/{userId}/contact`) |
| **Trigger** | `notification-service` needs an email address/display name for an outgoing email, or receives `user.profile_updated.v1`. |
| **Description** | Resolves fresh user contact info (email, fullName, phone, role) on-demand from `user-service` and keeps local contact records synchronized on profile update events. |
| **Preconditions** | `PRE-1`: Target `userId` exists in `user-service`. |
| **Post-conditions** | `POST-1`: Up-to-date recipient email and name are available for Thymeleaf email rendering. |
| **Normal Flow** | 1. On `user.profile_updated.v1`, `notification-service` updates its cached contact record.<br>2. When dispatching an email without a cached or inline address, `notification-service` calls `GET /api/v1/internal/users/{userId}/contact` (`X-Internal-Token`, connect `2000ms`, read `3000ms`).<br>3. Resolved contact is passed to the Email Delivery pipeline (`UC-NS-10`). |
| **Alternative Flows** | `1-AF`: **Inline Email in Event Payload** — Registration OTP events supply the target email directly before the user row exists in DB. |
| **Exceptions** | `1-EF`: **`user-service` Timeout / 404** — Email delivery marks `FAILED` for retry (`UC-NS-12`) or skips if user permanently deleted. |
| **Priority** | High |
| **Frequency of Use** | High — Executed whenever emailing users. |
| **Business Rules** | `BR-1`: Contact fetches enforce short timeouts (`connect=2000ms`, `read=3000ms`). |
| **Other Information** | Internal client calls `GET /api/v1/internal/users/{userId}/contact`. |
| **Assumptions** | `AS-1`: `user-service` is the single source of truth for verified email addresses. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Notif["notification-service"]
        N1{Inline Email or Cached?}
        N2[GET /internal/users/id/contact]
        N3[Proceed to Email Dispatch]
    end
    N1 -->|Yes| N3
    N1 -->|No| N2 --> N3
```

---

### UC-NS-07 – Initialize & Manage User Notification Preferences

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-07` – Initialize & Manage User Notification Preferences (Consolidates v1.0 `UC-NS-07`, `UC-NS-08`) |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `notification-service` |
| **Trigger** | User opens Notification Settings to toggle Email/In-App/Push preferences per notification category. |
| **Description** | Lazily initializes default preferences (opt-in) and allows users to customize channel settings per `NotificationType`, while strictly blocking opt-out of the 5 mandatory transactional/security types. |
| **Preconditions** | `PRE-1`: User is authenticated. |
| **Post-conditions** | `POST-1`: User preference matrix persisted in `notification_svc.notification_preferences`. |
| **Normal Flow** | 1. User calls `GET /api/v1/notifications/preferences`; if uninitialized, system returns/creates default preferences.<br>2. User updates toggles via `PUT /api/v1/notifications/preferences` specifying `notificationType`, `channel` (`EMAIL`/`IN_APP`/`PUSH`), and `enabled`.<br>3. `PreferenceServiceImpl` checks whether `notificationType` is in `MANDATORY_TYPES`; if disabling a mandatory type, rejects `[see 1-EF]`, otherwise saves and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Reset / Re-enable Channel** — Re-enabling a previously muted type takes effect immediately for subsequent events. |
| **Exceptions** | `1-EF`: **Attempt to Disable Mandatory Type** — Disabling `ORDER_CREATED`, `ORDER_PAID`, `ORDER_CANCELLED`, `PASSWORD_RESET`, or `PASSWORD_CHANGED` returns `400 Bad Request`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — User settings management. |
| **Business Rules** | `BR-1`: `MANDATORY_TYPES = {ORDER_CREATED, ORDER_PAID, ORDER_CANCELLED, PASSWORD_RESET, PASSWORD_CHANGED}` cannot be disabled.<br>`BR-2`: `ChannelType` ∈ `{EMAIL, PUSH, IN_APP}`. |
| **Other Information** | Controller: `PreferenceController` (`GET/PUT /api/v1/notifications/preferences`). |
| **Assumptions** | `AS-1`: Absence of an explicit preference row defaults to enabled. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[GET / PUT /api/v1/notifications/preferences]
    end
    subgraph Notif["notification-service"]
        N1{Disabling Mandatory Type?}
        N2[Save Preference Matrix -> 200 OK]
        N3[Return 400 Mandatory Notification Cannot Be Muted]
    end
    U1 --> N1
    N1 -->|No| N2
    N1 -->|Yes| N3
```

---

### UC-NS-09 – Transform Domain Events into Multi-Channel Notifications

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-09` – Transform Domain Events into Multi-Channel Notifications |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | System (`notification-service`) |
| **Secondary Actors** | Gmail SMTP (`UC-NS-10`), WebSocket STOMP (`UC-NS-11`) |
| **Trigger** | Invoked immediately after event ingestion (`UC-NS-01`). |
| **Description** | Maps incoming domain events into one of **35 typed `NotificationType` values**, resolves target `NotificationAudience` (`BUYER`, `SELLER`, `ADMIN`, `SYSTEM`), enforces user preferences & Security P0 OTP Email-Only routing, and dispatches to Email and/or In-App WebSocket channels. |
| **Preconditions** | `PRE-1`: Event has been accepted and deduplicated in `UC-NS-01`. |
| **Post-conditions** | `POST-1`: Non-OTP In-App notifications persisted in `notifications` table and pushed via STOMP (`UC-NS-11`).<br>`POST-2`: Email notifications queued/dispatched via Gmail SMTP (`UC-NS-10`) with `DeliveryStatus` tracking. |
| **Normal Flow** | 1. Mapper resolves `NotificationType` (e.g., `OUTBID`, `AUCTION_WON`, `AUCTION_CANCELLED`, `AUCTION_ENDED`, `ORDER_CREATED`, `ORDER_PAID`, `ORDER_CANCELLED`, `ORDER_REFUND`, `SHIPMENT_DELIVERED`, `SHIPMENT_FAILED`, `WELCOME`, `REGISTRATION_OTP`, `PASSWORD_RESET`, `PASSWORD_CHANGED`, `REPUTATION_PENALTY`, `TRUST_LEVEL_CHANGED`, `SYSTEM_ANNOUNCEMENT`, `CATEGORY_MAPPING_REVIEWED/REQUESTED`, `STORE_REGISTRATION_SUBMITTED`, `STORE_APPROVED/REJECTED`, `WALLET_TOPUP`, `WITHDRAW_OTP`, `PRODUCT_*`, `VOUCHER_*`, `CATEGORY_*`, `PROFILE_UPDATED`, `ADDRESS_*`).<br>2. **Security P0 OTP Guard (`SCRUM-235`):** If type is `REGISTRATION_OTP`, `PASSWORD_RESET`, or `WITHDRAW_OTP`, routes strictly to **EMAIL only** and skips In-App DB persistence & WebSocket push.<br>3. For all other types, evaluates user preferences (overriding opt-out for `MANDATORY_TYPES`), persists In-App record, pushes STOMP (`UC-NS-11`), and triggers Email (`UC-NS-10`) if Email channel is enabled. |
| **Alternative Flows** | `1-AF`: **Admin Broadcast Event** — Events targeted at `NotificationAudience.ADMIN` (e.g., new Store KYC or Category Mapping request) push to `/topic/admin/notifications`. |
| **Exceptions** | `1-EF`: **Unmapped Event Type** — Logged safely without throwing unhandled error. |
| **Priority** | High |
| **Frequency of Use** | Very High — Core notification routing engine. |
| **Business Rules** | `BR-1`: Plaintext 6-digit OTPs (`REGISTRATION_OTP`, `PASSWORD_RESET`, `WITHDRAW_OTP`) are NEVER stored in `notifications` or exposed via `GET /api/v1/notifications`.<br>`BR-2`: 35 distinct `NotificationType` values supported across 4 audiences. |
| **Other Information** | Enums: `NotificationType` (35 values), `NotificationAudience`, `ChannelType`, `DeliveryStatus`. |
| **Assumptions** | `AS-1`: All notification copy and HTML email templates are localized consistently. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Notif["notification-service"]
        N1[Map Event to 1 of 35 NotificationTypes] --> N2{OTP Type?}
        N2 -->|Yes| N3[Send EMAIL Only via UC-NS-10; Skip In-App DB]
        N2 -->|No| N4[Check Preferences & Mandatory Rules]
        N4 --> N5[Persist In-App + Push STOMP UC-NS-11]
        N4 --> N6[Dispatch HTML Email UC-NS-10 if Enabled]
    end
```

---

### UC-NS-10 – Deliver Transactional HTML Email via Gmail SMTP

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-10` – Deliver Transactional HTML Email via Gmail SMTP (Replaces v1.0 Gmail API) |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | System (`notification-service`) |
| **Secondary Actors** | Gmail SMTP (`smtp.gmail.com:587`, STARTTLS), Thymeleaf Template Engine |
| **Trigger** | `UC-NS-09` routes a notification (including OTPs, Welcome, Order/Auction/KYC updates) to the `EMAIL` channel. |
| **Description** | Renders responsive Thymeleaf HTML templates and transmits emails over authenticated STARTTLS Gmail SMTP with built-in concurrency & pacing throttling (`max-concurrent-sends = 1`, `min-send-interval-ms = 250`) to prevent Gmail SMTP rate-limit bans, preserving template metadata on failure for lossless retries. |
| **Preconditions** | `PRE-1`: Valid recipient email resolved (`UC-NS-06`) and Gmail SMTP credentials configured. |
| **Post-conditions** | `POST-1`: Delivery log transitions `PENDING → SENT` on success, or `PENDING → FAILED` (with template name & variables preserved) for `UC-NS-12` retry. |
| **Normal Flow** | 1. System renders Thymeleaf HTML email template with event variables.<br>2. Rate limiter acquires send slot (`max-concurrent-sends = 1`, minimum `250 ms` gap since last send).<br>3. `JavaMailSender` transmits MIME HTML message via `smtp.gmail.com:587` (`STARTTLS required`, `10,000ms` connect/read/write timeouts).<br>4. Delivery record marked `DeliveryStatus.SENT`. |
| **Alternative Flows** | `1-AF`: **Transient SMTP Error / Network Timeout** — Marks delivery `DeliveryStatus.FAILED`, preserving template name & context so `EmailRetryWorker` (`UC-NS-12`) retries with full HTML formatting (`SCRUM-241`). |
| **Exceptions** | `1-EF`: **Invalid Email Syntax** — Marked `CANCELLED`/`FAILED` permanently without endless retry. |
| **Priority** | High |
| **Frequency of Use** | High — Delivers every OTP, order confirmation, and auction win alert. |
| **Business Rules** | `BR-1`: `MAIL_HOST = smtp.gmail.com`, `MAIL_PORT = 587`, STARTTLS required, `10s` timeouts.<br>`BR-2`: Throttling: `max-concurrent-sends = 1`, `min-send-interval-ms = 250`. |
| **Other Information** | Config: `services/notification-service/src/main/resources/application.yml`. |
| **Assumptions** | `AS-1`: Gmail App Password is injected via environment secrets. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Notif["notification-service"]
        N1[Render Thymeleaf HTML] --> N2[Acquire Rate Limiter 1 Concurrent / 250ms Gap]
        N2 --> N3[Send via Gmail SMTP :587 STARTTLS]
        N3 --> N4{Sent OK?}
        N4 -->|Yes| N5[Mark DeliveryStatus.SENT]
        N4 -->|No| N6[Mark FAILED + Preserve Template for UC-NS-12]
    end
```

---

### UC-NS-11 – Deliver Real-Time In-App Notification via WebSocket STOMP

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-11` – Deliver Real-Time In-App Notification via WebSocket STOMP |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | System (`notification-service`) |
| **Secondary Actors** | Connected SPA Clients |
| **Trigger** | `UC-NS-09` persists an In-App notification (or order/admin event) for a user or admin audience. |
| **Description** | Pushes live JSON notifications over Spring STOMP WebSockets (`NOTIFICATION_WS_ENABLED = true`) to user-specific queues (`/user/queue/notifications`, `/user/queue/orders`) and role-restricted admin topics (`/topic/admin/notifications`, `/topic/admin/orders`). |
| **Preconditions** | `PRE-1`: Notification is non-OTP and persisted in DB.<br>`PRE-2`: Recipient holds an active authenticated STOMP session (`UC-NS-15`). |
| **Post-conditions** | `POST-1`: Online recipients receive live toast/bell badge updates instantaneously; offline recipients sync on reconnect (`UC-NS-13`). |
| **Normal Flow** | 1. Service persists In-App notification record.<br>2. If `NOTIFICATION_WS_ENABLED == true`, `SimpMessagingTemplate` pushes payload to `/user/{userId}/queue/notifications` (or `/user/{userId}/queue/orders`, or `/topic/admin/*` for Admin audience).<br>3. Frontend updates unread badge and displays real-time toast. |
| **Alternative Flows** | `1-AF`: **User Currently Offline** — Notification remains persisted as `unread` in DB and is loaded via `GET /api/v1/notifications` on next login. |
| **Exceptions** | `1-EF`: **WebSocket Push Failure** — Logged non-fatally; DB persistence guarantees zero lost notifications. |
| **Priority** | High |
| **Frequency of Use** | Very High — Instant UX updates for outbids, orders, and approvals. |
| **Business Rules** | `BR-1`: Non-admin clients are strictly blocked by `StompAuthChannelInterceptor` from subscribing to `/topic/admin/notifications` or `/topic/admin/orders`. |
| **Other Information** | STOMP destinations: `/user/queue/notifications`, `/user/queue/orders`, `/topic/admin/notifications`, `/topic/admin/orders`. |
| **Assumptions** | `AS-1`: Client reconnects automatically with a fresh `WsTicket` (`UC-NS-15`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Notif["notification-service"]
        N1[Persist Non-OTP In-App Notification] --> N2[Push STOMP to User Queue or Admin Topic]
    end
    subgraph SPA["Connected Frontend"]
        S1[Increment Unread Badge & Show Toast]
    end
    N2 --> S1
```

---

### UC-NS-12 – Retry Failed Email & Chat Outbox Deliveries

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-12` – Retry Failed Email & Chat Outbox Deliveries |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | System Workers (`EmailRetryWorker`, `ChatOutboxRelay`) |
| **Secondary Actors** | Gmail SMTP, STOMP Broker |
| **Trigger** | `EmailRetryWorker` runs every `10,000 ms` (batch `10`), and `ChatOutboxRelay` runs every `3,000 ms` (batch `50`). |
| **Description** | Automatically recovers from transient Gmail SMTP failures (preserving original Thymeleaf template & parameters per `SCRUM-241`) and guarantees reliable real-time chat outbox delivery (`MAX_RETRIES = 10`, `30s` lease lock). |
| **Preconditions** | `PRE-1`: One or more email delivery records are `FAILED` (below max retry cap) or chat outbox records are `PENDING`/`FAILED` with expired lease. |
| **Post-conditions** | `POST-1`: Successfully retried deliveries transition to `SENT`/`PUBLISHED`; exhausted items remain logged as `FAILED` for Ops inspection. |
| **Normal Flow** | 1. **Email Retry:** Every `10s`, `EmailRetryWorker` claims up to `10` failed email deliveries, re-renders preserved Thymeleaf HTML template, and resends via throttled SMTP (`UC-NS-10`).<br>2. **Chat Outbox Retry:** Every `3s`, `ChatOutbox` worker leases up to `50` events (`DEFAULT_LEASE_DURATION = 30s`, status `PROCESSING`), pushes STOMP chat event (`CHAT_MESSAGE_CREATED` / `CHAT_CONVERSATION_READ`), and marks `PUBLISHED` (or retries up to `MAX_RETRIES = 10`). |
| **Alternative Flows** | `1-AF`: **No Pending Retries** — Workers exit immediately with zero overhead. |
| **Exceptions** | `1-EF`: **Retry Cap Exhausted** — Item transitions permanently to terminal `FAILED` and emits error metric. |
| **Priority** | High |
| **Frequency of Use** | High — Runs continuously in background. |
| **Business Rules** | `BR-1`: Email retry: `fixed-delay-ms = 10000`, `batch-size = 10`, preserves Thymeleaf template metadata.<br>`BR-2`: Chat outbox: `poll-delay-ms = 3000`, `batch-size = 50`, `MAX_RETRIES = 10`, `DEFAULT_LEASE_DURATION = 30s`. |
| **Other Information** | Config: `application.yml`; Entity: `ChatOutboxEvent` (`PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED`). |
| **Assumptions** | `AS-1`: Lease locking prevents duplicate dispatch across horizontal replicas. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Workers["Background Retry Workers"]
        W1[EmailRetryWorker 10s/batch 10] --> W2[Re-render Preserved Thymeleaf & Resend SMTP]
        W3[ChatOutbox 3s/batch 50/lease 30s] --> W4[Push STOMP Chat Event -> PUBLISHED or Retry <= 10]
    end
```

---

### UC-NS-13 – View Notification History, Unread Count & Delete Notifications

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-13` – View Notification History, Unread Count & Delete Notifications (Revises v1.0 `UC-NS-13`, `UC-NS-14`) |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `notification-service` |
| **Trigger** | User loads header bell badge, opens Notification Center, or cleans up read/individual notifications. |
| **Description** | Retrieves paginated user notifications (strictly excluding redacted OTP emails), serves fast unread badge counts, and supports deleting individual notifications (`DELETE /{id}`) or bulk-clearing read notifications (`DELETE /read`) — updating v1.0 which previously disallowed deletion. |
| **Preconditions** | `PRE-1`: User is authenticated. |
| **Post-conditions** | `POST-1`: Scoped notifications/unread count returned, or owned notification(s) deleted. |
| **Normal Flow** | 1. Header calls `GET /api/v1/notifications/unread-count` for live badge number.<br>2. User opens Notification Center calling `GET /api/v1/notifications?page=0&size=20`.<br>3. User optionally deletes a single notification (`DELETE /api/v1/notifications/{id}`) or clears all read notifications (`DELETE /api/v1/notifications/read`) `[see 1-AF]`. |
| **Alternative Flows** | `1-AF`: **No Read Notifications to Clear** — `DELETE /read` returns `200 OK` (`deletedCount = 0`). |
| **Exceptions** | `1-EF`: **Deleting Another User's Notification** — Returns `403/404`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Loaded on every page session. |
| **Business Rules** | `BR-1`: Users can only read/delete notifications where `recipientId == currentUserId`.<br>`BR-2`: OTP notifications never appear in `GET /api/v1/notifications`. |
| **Other Information** | Controller: `NotificationController` (`GET /api/v1/notifications`, `GET /unread-count`, `DELETE /read`, `DELETE /{id}`). |
| **Assumptions** | `AS-1`: Pagination defaults protect database response times. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Authenticated User"]
        U1[GET /unread-count & GET /notifications] --> U2[Optional: DELETE /id or DELETE /read]
    end
    subgraph Notif["notification-service"]
        N1[Return Scoped Non-OTP Feed & Unread Count]
        N2["Verify Owner & Delete Notifications"]
    end
    U1 --> N1
    U2 --> N2
```

---

### UC-NS-15 – Establish Authenticated WebSocket Connection via Single-Use Ticket

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-15` – Establish Authenticated WebSocket Connection via Single-Use Ticket |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator (SPA WebSocket Client) |
| **Secondary Actors** | Redis (`ws:ticket:*`), `StompAuthChannelInterceptor` |
| **Trigger** | Authenticated SPA initializes real-time notifications and chat WebSocket connection on login or reconnect. |
| **Description** | Replaces raw JWT WebSocket headers with a secure 2-step **single-use 60-second `WsTicket`** exchange stored in Redis, preventing JWT leakage in WebSocket URLs/logs and enforcing per-role STOMP subscription authorization. |
| **Preconditions** | `PRE-1`: User holds a valid RS256 Access JWT. |
| **Post-conditions** | `POST-1`: Single-use ticket consumed (`DELETE` from Redis); authenticated STOMP session active on allowed queues/topics.<br>`POST-2`: Client fetches any missed notifications via `UC-NS-13`. |
| **Normal Flow** | 1. SPA calls `POST /api/v1/notifications/ws-ticket` with `Authorization: Bearer <JWT>`.<br>2. `WebSocketTicketService` generates an opaque cryptographic ticket, stores `ws:ticket:{ticket}` → `{userId, role}` in Redis with **`TICKET_TTL_SECONDS = 60`**, and returns `{ticket}`.<br>3. SPA opens STOMP WebSocket connection passing the ticket on CONNECT.<br>4. `StompAuthChannelInterceptor` validates and atomically consumes (deletes) the Redis ticket, binds Principal `{userId, role}`, and validates SUBSCRIBE frames against `USER_ALLOWED_SUBSCRIPTIONS` (`/user/queue/notifications`, `/user/queue/orders`, `/user/queue/chat.messages`, `/user/queue/chat.read`; plus `/topic/admin/*` strictly for `ROLE_ADMIN`). |
| **Alternative Flows** | `1-AF`: **Network Drop & Reconnect** — Client requests a fresh `WsTicket` and syncs missed messages/notifications via REST. |
| **Exceptions** | `1-EF`: **Raw Bearer JWT Passed on STOMP CONNECT** — `StompAuthChannelInterceptor` explicitly rejects connection (`401/ERROR`).<br>`2-EF`: **Expired (> 60s) or Reused Ticket** — Connection rejected.<br>`3-EF`: **Unauthorized Topic Subscription (e.g., Buyer subscribing `/topic/admin/notifications`)** — SUBSCRIBE frame rejected. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executed once per user browser session & reconnect. |
| **Business Rules** | `BR-1`: `TICKET_TTL_SECONDS = 60`; tickets are strictly single-use.<br>`BR-2`: Raw Bearer JWTs are prohibited on STOMP CONNECT frames. |
| **Other Information** | Controller: `WsTicketController` (`POST /api/v1/notifications/ws-ticket`); `StompAuthChannelInterceptor.java`. |
| **Assumptions** | `AS-1`: Redis is operational for ticket issuance & atomic consumption. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph SPA["SPA Client"]
        C1[POST /notifications/ws-ticket with Bearer JWT] --> C2[STOMP CONNECT with Ticket]
        C2 --> C3[SUBSCRIBE Allowed Queues & Sync Missed via REST]
    end
    subgraph Notif["notification-service + Redis"]
        N1[Mint Ticket in Redis ws:ticket:* TTL 60s]
        N2{Valid Unused Ticket & Not Raw JWT?}
        N3[Consume Ticket, Bind Principal & Authorize Subscriptions]
        N4[Reject STOMP Frame]
    end
    C1 --> N1 --> C2 --> N2
    N2 -->|Yes| N3 --> C3
    N2 -->|No| N4
```

---

### UC-NS-16 – Mark Single or All Notifications as Read

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-16` – Mark Single or All Notifications as Read |
| **Created By** | Notification Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-13 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `notification-service` |
| **Trigger** | User clicks an unread notification or clicks "Mark all as read". |
| **Description** | Updates read status and `readAt` timestamp for one owned notification or all unread notifications for the authenticated user, decrementing the unread badge counter. |
| **Preconditions** | `PRE-1`: User is authenticated. |
| **Post-conditions** | `POST-1`: Target notification(s) marked `isRead = true` with `readAt` timestamp. |
| **Normal Flow** | 1. Single: User calls `PATCH /api/v1/notifications/{id}/read` `[see 1-AF]`.<br>2. System verifies ownership, sets `isRead = true` & `readAt = now`, and returns updated notification + new unread count. |
| **Alternative Flows** | `1-AF`: **Mark All Read** — User calls `PUT /api/v1/notifications/read-all`; system updates all unread rows for `currentUserId` in a single batch query. |
| **Exceptions** | `1-EF`: **Notification Not Owned / Not Found** — Returns `403/404`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Daily notification interaction. |
| **Business Rules** | `BR-1`: Idempotent — marking an already-read notification returns `200 OK` preserving original `readAt`. |
| **Other Information** | Endpoints: `PATCH /api/v1/notifications/{id}/read`, `PUT /api/v1/notifications/read-all`. |
| **Assumptions** | `AS-1`: Unread badge updates optimistically in UI and reconciles with response. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[PATCH /id/read or PUT /read-all]
    end
    subgraph Notif["notification-service"]
        N1[Verify Owner -> Set isRead=true & readAt -> Return Updated Count]
    end
    U1 --> N1
```

---

## 3. Newly Added Real-Time Chat Use Cases (`UC-NS-17` – `UC-NS-20`)

### UC-NS-17 – Open, List & Browse Real-Time Chat Conversations

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-17` – Open, List & Browse Real-Time Chat Conversations |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller / Administrator / Moderator |
| **Secondary Actors** | `user-service` (Authorization), `commerce-service` (Dispute validation), `notification-service` |
| **Trigger** | User clicks "Chat with Seller", opens a Dispute Complaint room, or opens the floating Chat Widget inbox. |
| **Description** | Idempotently opens or retrieves a scoped conversation across three channel types (`COMMERCE`, `AUCTION`, `COMPLAINT`), lists the user's paginated inbox (max page size `50`), and lists contextual shared items (`PRODUCT`/`AUCTION`) linked to the conversation. |
| **Preconditions** | `PRE-1`: User is authenticated and `ACTIVE` (verified via `user-service` authorization check).<br>`PRE-2`: For `COMPLAINT`, referenced dispute exists in `commerce-service` and user is Buyer, Seller, or assigned Admin/Moderator. |
| **Post-conditions** | `POST-1`: Conversation (`ACTIVE`) exists with validated participant roles (`BUYER`, `SELLER`, `ADMIN`, `MODERATOR`).<br>`POST-2`: Paginated conversation list with last message preview & unread count returned. |
| **Normal Flow** | 1. User calls `POST /api/v1/chat/conversations` specifying `channelType` (`COMMERCE`, `AUCTION`, `COMPLAINT`), counterparty/seller ID, and optional reference (`productId`, `auctionId`, or `disputeCode`).<br>2. `ChatConversationServiceImpl` validates active user status & dispute eligibility (for `COMPLAINT` via `InternalDisputeController`), returning existing matching conversation or creating a new `ACTIVE` one.<br>3. User lists inbox via `GET /api/v1/chat/conversations?page=&size=` (`MAX_PAGE_SIZE = 50`).<br>4. User inspects referenced products/auctions inside the room via `GET /api/v1/chat/conversations/{conversationId}/items`. |
| **Alternative Flows** | `1-AF`: **Existing Conversation Reopened** — Returns existing conversation ID instead of duplicating threads between the same Buyer/Seller/context. |
| **Exceptions** | `1-EF`: **Suspended Account or Non-Participant** — Returns `403 Forbidden`.<br>`2-EF`: **Invalid Dispute Code for `COMPLAINT`** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | High — Real-time Buyer–Seller pre-sale and post-sale communication. |
| **Business Rules** | `BR-1`: `ChatChannelType` ∈ `{COMMERCE, AUCTION, COMPLAINT}`; `ChatConversationStatus` ∈ `{ACTIVE, CLOSED, ARCHIVED}`; `ChatItemType` ∈ `{PRODUCT, AUCTION}`.<br>`BR-2`: `MAX_PAGE_SIZE = 50`. |
| **Other Information** | Controller: `ChatConversationController` (`POST/GET /api/v1/chat/conversations`, `GET /{conversationId}/items`). |
| **Assumptions** | `AS-1`: All participants must pass live status check (`ACTIVE`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller / Admin"]
        U1[POST /chat/conversations or GET Inbox]
    end
    subgraph Notif["notification-service"]
        N1[Verify Active User & Dispute Access if COMPLAINT]
        N2[Return Existing or Create ACTIVE Conversation + Items]
    end
    U1 --> N1 --> N2
```

---

### UC-NS-18 – Send, Receive & Paginate Real-Time Chat Messages

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-18` – Send, Receive & Paginate Real-Time Chat Messages |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller / Administrator / Moderator |
| **Secondary Actors** | `notification-service` (`ChatMessageServiceImpl`, `ChatOutbox`, WebSocket STOMP) |
| **Trigger** | Participant sends a `TEXT`, `IMAGE`, or `ITEM_SHARE` message in an active conversation or scrolls up through message history. |
| **Description** | Persists idempotent chat messages (up to `4,000` chars, up to `6` pre-uploaded attachments, or shared Product/Auction card) alongside a `ChatOutboxEvent` (`CHAT_MESSAGE_CREATED`) for guaranteed real-time STOMP push to `/user/queue/chat.messages`. |
| **Preconditions** | `PRE-1`: Caller is an active participant of `{conversationId}` and conversation status is `ACTIVE`.<br>`PRE-2`: Message length `<= 4000` chars and attachments `<= 6`. |
| **Post-conditions** | `POST-1`: Message persisted uniquely per `uq_chat_msg_idempotency` and `ChatOutboxEvent(CHAT_MESSAGE_CREATED)` written.<br>`POST-2`: All participants receive live message payload on `/user/queue/chat.messages`. |
| **Normal Flow** | 1. Participant fetches paginated history via `GET /api/v1/chat/conversations/{conversationId}/messages` (`MAX_HISTORY_PAGE_SIZE = 100`).<br>2. Participant sends message (`messageType`: `TEXT`/`IMAGE`/`ITEM_SHARE`, `content <= 4000`, optional `attachmentTokens <= 6`, optional `itemRef`, `idempotencyKey`) to `POST /api/v1/chat/conversations/{conversationId}/messages`.<br>3. `ChatMessageServiceImpl` verifies participant membership, validates HMAC attachment upload tokens (if any), inserts message with unique idempotency constraint, writes `CHAT_MESSAGE_CREATED` to `chat_outbox_events`, and pushes live update over `/user/queue/chat.messages`. |
| **Alternative Flows** | `1-AF`: **Duplicate Idempotency Key (Retry on Poor Network)** — `uq_chat_msg_idempotency` returns the original saved message without duplicating chat bubbles.<br>`2-AF`: **System Event Message (`SYSTEM`)** — Automated participant/dispute updates insert `ChatMessageType.SYSTEM` messages. |
| **Exceptions** | `1-EF`: **Non-Participant or Closed Conversation** — Returns `403/409`.<br>`2-EF`: **Content > 4000 Chars or > 6 Attachments** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Real-time messaging traffic. |
| **Business Rules** | `BR-1`: `MAX_CONTENT_LENGTH = 4000`, `MAX_ATTACHMENTS_PER_MESSAGE = 6`, `MAX_HISTORY_PAGE_SIZE = 100`.<br>`BR-2`: `ChatMessageType` ∈ `{TEXT, IMAGE, ITEM_SHARE, SYSTEM}`; `ChatSenderRole` ∈ `{BUYER, SELLER, ADMIN, MODERATOR, SYSTEM}`. |
| **Other Information** | Controller: `ChatMessageController` (`GET/POST /api/v1/chat/conversations/{conversationId}/messages`). |
| **Assumptions** | `AS-1`: Clients subscribe to `/user/queue/chat.messages` via `UC-NS-15`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Sender["Participant"]
        S1[POST /chat/conversations/id/messages + IdempotencyKey]
    end
    subgraph Notif["notification-service"]
        N1{Participant & ACTIVE & <=4000 chars / <=6 files?}
        N2[Persist Message + ChatOutbox CHAT_MESSAGE_CREATED]
        N3[Push STOMP /user/queue/chat.messages to All Participants]
        N4[Return 400/403/409]
    end
    S1 --> N1
    N1 -->|Yes| N2 --> N3
    N1 -->|No| N4
```

---

### UC-NS-19 – Upload & Download Authenticated Chat Image Attachments

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-19` – Upload & Download Authenticated Chat Image Attachments |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller / Administrator / Moderator |
| **Secondary Actors** | MinIO / S3 (`nexus-chat-attachments`), `notification-service` |
| **Trigger** | A conversation participant attaches images (e.g., product photos or dispute evidence) or downloads an attachment inside a chat thread. |
| **Description** | Enforces strict security isolation for chat media: stores images only in private bucket `nexus-chat-attachments` (explicitly forbidding `nexus-product-images`), validates size (`<= 10MB`), count (`<= 6`), and MIME (`image/jpeg`, `image/png`, `image/webp`), issues HMAC-SHA256 signed upload tokens (`1800s` TTL), and authorizes every download against conversation membership. |
| **Preconditions** | `PRE-1`: Caller is a verified participant of `{conversationId}`.<br>`PRE-2`: Files are JPEG/PNG/WEBP and each `<= 10MB`. |
| **Post-conditions** | `POST-1`: Images stored privately in `nexus-chat-attachments` and HMAC-SHA256 upload tokens returned for attachment to `UC-NS-18`.<br>`POST-2`: Authorized participants stream image bytes via authenticated proxy endpoint. |
| **Normal Flow** | 1. Participant uploads 1–6 images via `POST /api/v1/chat/conversations/{conversationId}/attachments` (`multipart/form-data`).<br>2. System validates membership, count `<= 6`, size `<= 10MB` (`MAX_FILE_SIZE_BYTES`), and content type ∈ `{image/jpeg, image/png, image/webp}`.<br>3. System stores objects in private bucket `nexus-chat-attachments` (guarding against `FORBIDDEN_PUBLIC_PRODUCT_BUCKET = nexus-product-images`) and returns HMAC-SHA256 upload tokens (`TTL = 1800s`).<br>4. Participant attaches tokens in `POST .../messages` (`UC-NS-18`).<br>5. Any conversation participant downloads an image via `GET /api/v1/chat/conversations/{conversationId}/attachments/{attachmentId}/download` after membership check. |
| **Alternative Flows** | `1-AF`: **Unused Upload Token Expires (30 min)** — Token rejected on message send; unattached orphan object eligible for cleanup. |
| **Exceptions** | `1-EF`: **Non-Participant Download Attempt** — Returns `403 Forbidden`.<br>`2-EF`: **Unsupported File Type / > 10MB / > 6 Files** — Returns `400/413/415`.<br>`3-EF`: **Tampered HMAC Upload Token** — Returns `400/403`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Essential for dispute evidence and product inquiries. |
| **Business Rules** | `BR-1`: `MAX_FILE_SIZE_BYTES = 10MB`, `MAX_ATTACHMENTS_PER_MESSAGE = 6`, `ALLOWED_CONTENT_TYPES = {image/jpeg, image/png, image/webp}`.<br>`BR-2`: Upload token signed with `HmacSHA256`, TTL = `1800s`; strictly isolated from `nexus-product-images`. |
| **Other Information** | Endpoints: `POST /api/v1/chat/conversations/{conversationId}/attachments`, `GET .../attachments/{attachmentId}/download`. |
| **Assumptions** | `AS-1`: Spring multipart limit is `12MB/file` and `70MB/request` to comfortably validate 6 × 10MB batches. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Participant"]
        U1[Upload 1..6 Images <=10MB] --> U2[Attach HMAC Token to Message]
        U3[GET /attachments/id/download]
    end
    subgraph Notif["notification-service + Private S3"]
        N1{Member & Valid Type/Size?}
        N2[Store in nexus-chat-attachments + Return HMAC Token 1800s]
        N3{Participant of Conversation?}
        N4[Stream Private Attachment Bytes]
        N5[Return 400/403/415]
    end
    U1 --> N1
    N1 -->|Yes| N2 --> U2
    N1 -->|No| N5
    U3 --> N3
    N3 -->|Yes| N4
    N3 -->|No| N5
```

---

### UC-NS-20 – Mark Conversation Read, Add Complaint Participants & Sync Dispute Assignments

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-NS-20` – Mark Conversation Read, Add Complaint Participants & Sync Dispute Assignments |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Participant / Administrator / `commerce-service` (Internal Sync) |
| **Secondary Actors** | `notification-service`, WebSocket STOMP (`/user/queue/chat.read`) |
| **Trigger** | Participant views latest messages, Admin adds a moderator to a `COMPLAINT` conversation, or `commerce-service` syncs dispute assignment changes (`UC-CS-28`). |
| **Description** | Updates per-participant read cursors with real-time STOMP read receipts (`CHAT_CONVERSATION_READ` → `/user/queue/chat.read`), allows authorized Admins to add participants to `COMPLAINT` rooms, and synchronizes active `ADMIN`/`MODERATOR` dispute assignments automatically from `commerce-service`. |
| **Preconditions** | `PRE-1`: For read receipt: Caller is a participant of `{conversationId}`.<br>`PRE-2`: For dispute sync: Caller supplies valid `X-Internal-Token`. |
| **Post-conditions** | `POST-1`: Participant's `lastReadMessageId` updated and pushed to `/user/queue/chat.read`.<br>`POST-2`: `COMPLAINT` conversation participants exactly match active dispute assignments in `commerce-service`. |
| **Normal Flow** | 1. **Mark Read:** Participant calls `PATCH /api/v1/chat/conversations/{conversationId}/read`; system updates read cursor, writes `CHAT_CONVERSATION_READ` outbox event, and broadcasts to `/user/queue/chat.read`.<br>2. **Add Participant:** Admin calls `POST /api/v1/chat/conversations/{conversationId}/participants` to join an `ADMIN`/`MODERATOR` into a `COMPLAINT` thread.<br>3. **Internal Dispute Assignment Sync:** `commerce-service` calls `POST /api/v1/internal/chat/disputes/{disputeCode}/assignments/sync`; `InternalChatDisputeSyncController` adds newly assigned `ADMIN`/`MODERATOR` users, removes/deactivates revoked ones, and posts a `SYSTEM` audit message in the room. |
| **Alternative Flows** | `1-AF`: **No Complaint Room Opened Yet** — Sync records assignment eligibility so when the room opens, assigned moderators are automatically attached. |
| **Exceptions** | `1-EF`: **Invalid Role (`not ADMIN/MODERATOR`) or Non-COMPLAINT Channel** — Returns `400/403`.<br>`2-EF`: **Invalid Internal Token** — Returns `401/403`. |
| **Priority** | High |
| **Frequency of Use** | High — Read receipts fire continuously; sync fires on every dispute assignment. |
| **Business Rules** | `BR-1`: `VALID_ASSIGNMENT_ROLES = {ADMIN, MODERATOR}`.<br>`BR-2`: Revoked moderators immediately lose read/write/attachment access to the `COMPLAINT` conversation. |
| **Other Information** | Endpoints: `PATCH /api/v1/chat/conversations/{conversationId}/read`, `POST .../participants`, `POST /api/v1/internal/chat/disputes/{disputeCode}/assignments/sync`. |
| **Assumptions** | `AS-1`: Read receipts are idempotent and monotonic. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Actors["Participant / Admin / commerce-service"]
        A1[PATCH /chat/conversations/id/read]
        A2[POST /internal/chat/disputes/code/assignments/sync]
    end
    subgraph Notif["notification-service"]
        N1[Update Read Cursor + Push /user/queue/chat.read]
        N2[Sync Active ADMIN/MODERATOR Participants + Post SYSTEM Notice]
    end
    A1 --> N1
    A2 --> N2
```
