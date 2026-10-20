# Kế hoạch Triển khai Notification Service (Web Real-time + Email)

> **Project Nexus – E-Commerce & Auction Platform**  
> **Dựa trên:** SRS v1.0 (Mục 2.6, 2.7, 2.8, 3.2, 4, 5) & [ADR-0001 (Clean Architecture & Transactional Outbox)](file:///d:/1.%20FPT%20Document/Sem6/Project/nexus-ecommerce-auction/docs/adr/0001-clean-architecture-and-outbox.md)  
> **Trạng thái:** Đã phê duyệt (Approved - Aligned with Nexus System)  
> **Phiên bản:** 2.0 (Đã đồng bộ với mã nguồn thực tế và schema cơ sở dữ liệu)

---

## 1. Phạm vi và Ràng buộc Nghiệp vụ (SRS & UC)

| Nội dung | Yêu cầu SRS / UC | Hiện thực hóa trong Nexus |
|---|---|---|
| **Kênh thông báo (MVP)** | Email (transactional/system) và In-App Web Push (real-time qua WebSocket). | - **In-App Real-time:** WebSocket (STOMP) + Redis Pub/Sub.<br>- **Email:** `JavaMailSender` (SMTP / SES) + Thymeleaf template. |
| **Cơ chế Trigger** | Event-driven: Consume domain events từ các service khác; 1 event có thể phát sinh nhiều notification trên nhiều kênh. | Transactional Outbox từ `user`, `auction`, `commerce`, `catalog`, `fulfillment` $\rightarrow$ Relay vào `inbox_event` của `notification-service`. |
| **Tùy chọn người dùng (Preferences)** | Cho phép bật/tắt theo loại và kênh thông báo. **Notification liên quan đến order / payment / security không được phép tắt** (SRS 2.7). | - Quản lý qua bảng `notification_preference`.<br>- Cờ `is_mandatory = true` trên bảng `notification` tự động bỏ qua preference. |
| **Giao vận & Thử lại (Delivery & Retry)** | Có trạng thái chi tiết, thử lại lỗi tạm thời (`retry_limit = 3`), lỗi vĩnh viễn không thử lại. | Bảng `notification_channel` + `notification_delivery_attempt`, backoff: 1 phút $\rightarrow$ 5 phút $\rightarrow$ 15 phút. |
| **Lịch sử & Kiểm toán (Audit / Log)** | Người dùng xem được lịch sử thông báo trong app. Log đầy đủ: tạo, gửi, lỗi, retry, trạng thái cuối (SRS 3.2.1 & 5.8). | - Bảng `notification` (phân trang, unread badge).<br>- Bảng `event_log` lưu vết truy nguyên với `trace_id` (lưu $\ge 90$ ngày). |
| **Health Check & Giám sát** | Kiểm tra kết nối định kỳ, phát hiện trạng thái Broker/DB/Redis (SRS 3.2.2). | Spring Boot Actuator `/actuator/health` kiểm tra PostgreSQL, Redis, Relay Worker. |
| **Hiệu năng & SLA** | Delivery $\le 1\text{s}$ (async outbid); Throughput $\ge 10.000\text{ msg/phút}$ (~$170\text{ msg/s}$). | SLA $\le 1\text{s}$ áp dụng từ lúc nhận event đến khi đẩy xuống WebSocket hoặc giao cho SMTP transport. |
| **Độ tin cậy** | Lỗi gửi notification không được phép làm rollback giao dịch đặt hàng / đấu giá; đảm bảo Eventual Consistency. | Sử dụng Transactional Outbox + Inbox. Gửi notification hoàn toàn bất đồng bộ. |
| **Kiến trúc** | Sở hữu database riêng (`notification_svc`), không đọc chéo DB; API versioned `/api/v1`; Stateless, scale ngang (SRS 5.6). | Clean / Hexagonal Architecture; multi-schema PostgreSQL (`notification_svc`); JWT stateless resource server. |

---

## 2. Kiến trúc Tổng thể & Dòng chảy Dữ liệu (Architecture & Data Flow)

```
[ Auction / Commerce / Fulfillment / User Service ]
        │  (Transactional Outbox - cùng ACID transaction với nghiệp vụ)
        ▼
   outbox_event (tại DB từng service)
        │
        │  (OutboxRelayJob quét PENDING và relay định kỳ)
        ▼
  POST /api/v1/internal/events (hoặc Redis Stream)
        │
+───────┴─────────────────────────────────────────────────────────────+
│                       NOTIFICATION SERVICE                          │
│                                                                     │
│  1. Ingestion: Lưu vào inbox_event (Primary Key = event_id)          │
│     -> Deduplication tự động (Bỏ qua nếu đã tồn tại)                │
│                                                                     │
│  2. Orchestrator (Domain Service):                                  │
│     -> Phân tích event_type & payload                               │
│     -> Lấy thông tin người nhận (bảng user_contact / payload)       │
│     -> Kiểm tra Preference (bỏ qua nếu is_mandatory = true)         │
│     -> Ghi bản ghi notification + notification_channel (PENDING)    │
│     -> Ghi nhận vết kiểm toán vào event_log                         │
│                                                                     │
│  3. Multi-channel Dispatching:                                      │
│     ┌────────────────────────────────┬───────────────────────────┐  │
│     │  KÊNH 1: IN-APP WEBSOCKET       │  KÊNH 2: EMAIL WORKER     │  │
│     │  - Ưu tiên cao (Outbid <= 1s)   │  - Bất đồng bộ (Async)    │  │
│     │  - Redis Pub/Sub fan-out       │  - Thymeleaf Template     │  │
│     │  - Spring STOMP Handler        │  - JavaMailSender (SMTP)  │  │
│     │  - Lưu log delivery attempt    │  - Retry backoff (max 3)  │  │
│     └────────────────────────────────┴───────────────────────────┘  │
+───────────────────────┬───────────────────────────┬─────────────────+
                        │                           │
                        ▼                           ▼
                 Browser (STOMP/WS)           Email Provider
```

### ⚡ Quyết định Kiến trúc Cốt lõi (Architectural Decisions):
1. **Không sử dụng RabbitMQ ngoài:** Tuân thủ [ADR-0001](file:///d:/1.%20FPT%20Document/Sem6/Project/nexus-ecommerce-auction/docs/adr/0001-clean-architecture-and-outbox.md), toàn bộ nền tảng dùng **Transactional Outbox + Inbox** với PostgreSQL. Tiết kiệm tài nguyên RAM khi chạy local dev và GitLab CI.
2. **WebSocket tích hợp trực tiếp trong Service:** Không tách thêm microservice WebSocket Gateway mới để giữ vững quy chuẩn **cố định 6 microservices** (port `18081` - `18086`) của dự án. Scale ngang thông qua **Redis Pub/Sub**.
3. **Phân tách Live Bid Feed vs Outbid Notification:**
   - **Live Bid Feed trong phòng đấu giá (Public Broadcast):** Thuộc trách nhiệm của `auction-service` (yêu cầu độ trễ cực thấp $\le 300\text{ms}$).
   - **Personal Outbid Notification (Thông báo cá nhân):** `notification-service` chỉ gửi riêng cho `previousBidderId` (người vừa bị trả giá vượt qua).
4. **Cô lập dữ liệu người nhận (Không đọc chéo DB):** `notification-service` duy trì bảng `user_contact` nhỏ, đồng bộ tự động qua domain event `user.registered.v1` và `user.updated.v1`.

---

## 3. Data Model (Schema `notification_svc`)

Tận dụng tối đa schema chuẩn [V1__init.sql](file:///d:/1.%20FPT%20Document/Sem6/Project/nexus-ecommerce-auction/services/notification-service/src/main/resources/db/migration/V1__init.sql) và bổ sung các bảng cần thiết qua migration `V2`.

### 3.1. Các bảng cốt lõi (Đã có sẵn trong V1)

* **`notification`**: Bản ghi thông báo gốc cho người dùng.
  * `id` (UUID, PK), `user_id` (UUID), `type` (VARCHAR, vd: `OUTBID`, `ORDER_PAID`), `title` (VARCHAR), `content` (TEXT).
  * `source_event_id` (UUID - định danh event gốc để chống duplicate).
  * `is_mandatory` (BOOLEAN - cờ thông báo bắt buộc, bỏ qua preference).
  * `is_read` (BOOLEAN), `read_at` (TIMESTAMPTZ), `created_at` (TIMESTAMPTZ).
  * *Constraint:* `ux_notification_dedup` UNIQUE (`source_event_id`, `user_id`, `type`).
* **`notification_channel`**: Quản lý từng kênh phát thông báo (EMAIL, PUSH, IN_APP).
  * `id` (UUID, PK), `notification_id` (FK `notification.id`).
  * `channel` (`EMAIL`, `PUSH`, `IN_APP`).
  * `recipient` (Email hoặc User ID).
  * `status` (`PENDING`, `SENT`, `FAILED`, `CANCELLED`).
  * `retry_count` (INT, default 0), `retry_limit` (INT, default 3), `is_retryable` (BOOLEAN), `next_retry_at` (TIMESTAMPTZ).
* **`notification_delivery_attempt`**: Lịch sử chi tiết từng lần thử gửi.
  * `id` (UUID, PK), `notification_channel_id` (FK), `attempt_no` (INT), `status`, `started_at`, `finished_at`, `error_code`, `error_message`, `provider_message_id`.
* **`notification_preference`**: Cấu hình bật/tắt kênh của người dùng.
  * `user_id` (UUID), `notification_type` (VARCHAR), `email_enabled`, `push_enabled`, `in_app_enabled`.
* **`inbox_event`**: Hàng đợi nhận event đảm bảo tính Idempotency (At-least-once $\rightarrow$ Exactly-once processing).
  * `event_id` (UUID, PK), `event_type`, `source_service`, `payload` (JSONB), `status` (`RECEIVED`, `PROCESSED`, `FAILED`), `trace_id`.
* **`event_log`**: Lưu nhật ký kiểm toán hệ thống ($\ge 90$ ngày theo SRS 3.2.1 & 5.8).
  * `event_id`, `event_type`, `source`, `trace_id`, `action`, `payload`, `occurred_at`.

### 3.2. Các bảng bổ sung trong `V2__add_templates_and_user_contact.sql`

```sql
SET search_path TO notification_svc;

-- Bảng lưu trữ mẫu template email / notification đa ngôn ngữ (vi, en)
CREATE TABLE IF NOT EXISTS notification_template (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type        VARCHAR(50) NOT NULL,
    channel     VARCHAR(10) NOT NULL,
    locale      VARCHAR(10) NOT NULL DEFAULT 'vi',
    subject     VARCHAR(255),
    body_format TEXT NOT NULL,          -- HTML hoặc Text template (Thymeleaf syntax)
    version     INT NOT NULL DEFAULT 1,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_template UNIQUE (type, channel, locale, version)
);

-- Bảng lưu snapshot thông tin liên hệ của user (đồng bộ từ user-service)
CREATE TABLE IF NOT EXISTS user_contact (
    user_id      UUID PRIMARY KEY,
    email        VARCHAR(255) NOT NULL,
    full_name    VARCHAR(150),
    locale       VARCHAR(10) NOT NULL DEFAULT 'vi',
    email_status VARCHAR(20) NOT NULL DEFAULT 'VALID', -- VALID, BOUNCED, COMPLAINED
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_user_contact_email ON user_contact (email);
```

---

## 4. Ma trận Mapping Domain Event $\rightarrow$ Notification

Tất cả tên sự kiện được chuẩn hóa theo quy ước `lowercase.dot.v1` đang chạy trong codebase Nexus:

| Domain Event Name | Nguồn Service | Kênh Web (In-App) | Kênh Email | Loại phân loại | Bắt buộc (Mandatory) |
|---|---|:---:|:---:|---|:---:|
| **`auction.bid.placed.v1`** | `auction-service` | **Có** (Gửi riêng cho `previousBidderId`) | Tùy preference | `AUCTION` | Không |
| **`auction.ended.v1`** / `auction.won.v1` | `auction-service` | **Có** (Người thắng + Seller) | **Có** | `TRANSACTIONAL` | **Có** |
| **`auction.cancelled.v1`** | `auction-service` | **Có** | **Có** | `AUCTION` | Không |
| **`order.created.v1`** | `commerce-service` | **Có** | **Có** | `TRANSACTIONAL` | **Có** |
| **`order.paid.v1`** / `order.payment_failed.v1` | `commerce-service` | **Có** | **Có** | `TRANSACTIONAL` | **Có** |
| **`order.cancelled.v1`** / `order.refund.v1` | `commerce-service` | **Có** | **Có** | `TRANSACTIONAL` | **Có** |
| **`shipment.delivered.v1`** / `shipment.failed.v1`| `fulfillment-service` | **Có** | **Có** | `TRANSACTIONAL` | **Có** |
| **`user.registered.v1`** | `user-service` | Không | **Có** (Welcome Email + Sync `user_contact`) | `SYSTEM` | Không |
| **`user.updated.v1`** | `user-service` | Không | Không (Chỉ sync `user_contact`) | `SYSTEM` | Không |
| **`user.password-reset-requested.v1`** | `user-service` | Không | **Có** (Mã OTP / Link Reset) | `TRANSACTIONAL` | **Có** |
| **`user.password-changed.v1`** | `user-service` | **Có** | **Có** (Cảnh báo bảo mật) | `TRANSACTIONAL` | **Có** |
| **`user.reputation.penalty.applied.v1`** | `user-service` | **Có** | Tùy preference | `SYSTEM` | Không |
| **`user.trust_level.changed.v1`** | `user-service` | **Có** | Tùy preference | `SYSTEM` | Không |

---

## 5. Thiết kế Chi tiết Kênh WebSocket (Web Real-Time)

1. **Giao thức & Framework:**
   - Sử dụng **STOMP over WebSocket** (`org.springframework.boot:spring-boot-starter-websocket`) có hỗ trợ SockJS fallback.
   - Endpoint kết nối: `/ws`
   - Client subscribe: `/user/queue/notifications` (kênh thông báo cá nhân) và `/topic/system-announcements` (thông báo toàn hệ thống).
2. **Xác thực Ticket-based Auth (Bảo mật cao):**
   - Không truyền JWT token trực tiếp trên URL `wss://...` để tránh lộ token trong access logs và proxy logs.
   - Client gọi: `POST /api/v1/notifications/ws-ticket` (kèm header `Authorization: Bearer <JWT>`).
   - Server sinh ticket ngẫu nhiên (UUID), lưu vào Redis: `Key: ws_ticket:<ticket> -> Value: <userId>`, thiết lập **TTL = 60 giây** (sử dụng 1 lần).
   - Client kết nối WebSocket: `wss://<host>/ws?ticket=<ticket>`.
   - Interceptor kiểm tra ticket trong Redis, hợp lệ thì gán `Principal = userId` và xóa ticket ngay lập tức.
3. **Scale ngang với Redis Pub/Sub:**
   - Khi một instance của `notification-service` cần đẩy tin cho `userId`, nó publish payload lên Redis topic `notification:user:<userId>`.
   - Tất cả các instance lắng nghe topic, instance nào đang giữ WebSocket connection của `userId` đó sẽ đẩy frame STOMP xuống client.
4. **Heartbeat & Tự phục hồi kết nối (Reconnect):**
   - STOMP Heartbeat cấu hình chu kỳ: 25s gửi / 25s nhận.
   - Khi reconnect sau rớt mạng, client gọi REST `GET /api/v1/notifications?since=<last_received_time>` để lấy bù các thông báo bị nhỡ trong lúc offline.

---

## 6. Thiết kế Chi tiết Kênh Email

1. **Công nghệ & Abstraction:**
   - Interface `EmailSenderPort` tách rời khỏi nhà cung cấp cụ thể.
   - Môi trường Local / Dev / CI: `JavaMailSender` (kết nối Mailpit / MailHog hoặc SMTP server).
   - Môi trường Production / Cloud: Adapter chuyển sang AWS SES hoặc SendGrid REST API mà không cần sửa domain logic.
2. **Template Engine:**
   - Sử dụng **Thymeleaf** (`spring-boot-starter-thymeleaf`).
   - Hỗ trợ đa ngôn ngữ (`vi` và `en`) thông qua Spring MessageSource (`messages_vi.properties`, `messages_en.properties`).
   - Layout template chung chuẩn responsive cho mobile và desktop (Header logo Nexus, body nội dung, footer hủy đăng ký & hỗ trợ).
3. **Xử lý Thử lại (Retry) & Circuit Breaker:**
   - Lỗi tạm thời (Network timeout, SMTP 421/450, Rate limit 429): Đẩy `next_retry_at` theo lũy tiến:
     $$\text{Lần 1: } +1\text{ phút} \longrightarrow \text{Lần 2: } +5\text{ phút} \longrightarrow \text{Lần 3: } +15\text{ phút}$$
   - Sau 3 lần thất bại: Đánh dấu trạng thái `FAILED`, ghi log lỗi vào `notification_delivery_attempt`.
   - Lỗi vĩnh viễn (Email không tồn tại 550, Mailbox disabled): Đánh dấu `FAILED` ngay lập tức, cập nhật `user_contact.email_status = 'BOUNCED'` để chặn gửi tiếp các lần sau.

---

## 7. Quy tắc Quyết định Gửi (Preference & Mandatory Engine)

Thứ tự xử lý mỗi khi có sự kiện cần gửi thông báo:

```
Nhận Event từ Inbox
       │
       ▼
Kiểm tra cấu hình kênh toàn cục (application.yml)
(notification.channels.email.enabled / notification.channels.websocket.enabled)
       │
       ├─► [Kênh tắt toàn cục] ──► Đánh dấu SKIPPED (Ghi event_log) ──► KẾT THÚC
       ▼
Kiểm tra tính BẮT BUỘC (is_mandatory == true hoặc Loại == TRANSACTIONAL)
       │
       ├─► [ĐÚNG] ──────────────► Bỏ qua Preference ──► GỬI NGAY
       ▼
Tra cứu bảng notification_preference của user_id
       │
       ├─► [Không có bản ghi] ──► Áp dụng mặc định hệ thống (Default: ENABLED) ──► GỬI
       ├─► [User TẮT kênh] ────► Đánh dấu SKIPPED (Ghi event_log) ──► KẾT THÚC
       └─► [User BẬT kênh] ────► GỬI
```

---

## 8. Danh mục REST API (`/api/v1/notifications`)

Tất cả API công khai đều yêu cầu Bearer JWT Token. User ID được trích xuất an toàn từ token qua `CurrentUser.id(auth)`.

| Phương thức | Endpoint | Mô tả | Phân quyền |
|---|---|---|---|
| **`GET`** | `/api/v1/notifications` | Lấy danh sách lịch sử thông báo (phân trang, filter `is_read`, `type`). | Đã đăng nhập (`sub = userId`) |
| **`GET`** | `/api/v1/notifications/unread-count` | Lấy số lượng thông báo chưa đọc (hiển thị badge chuông trên header). | Đã đăng nhập (`sub = userId`) |
| **`PATCH`** | `/api/v1/notifications/{id}/read` | Đánh dấu 1 thông báo là đã đọc. | Đã đăng nhập (chính chủ sở hữu) |
| **`PUT`** | `/api/v1/notifications/read-all` | Đánh dấu tất cả thông báo của người dùng là đã đọc. | Đã đăng nhập (`sub = userId`) |
| **`GET`** | `/api/v1/notifications/preferences` | Lấy cấu hình bật/tắt nhận tin hiện tại của người dùng. | Đã đăng nhập (`sub = userId`) |
| **`PUT`** | `/api/v1/notifications/preferences` | Cập nhật cấu hình bật/tắt (không được phép tắt thông báo mandatory). | Đã đăng nhập (`sub = userId`) |
| **`POST`** | `/api/v1/notifications/ws-ticket` | Xin ticket 1 lần có thời hạn 60s để kết nối WebSocket. | Đã đăng nhập (`sub = userId`) |
| **`POST`** | `/api/v1/internal/events` | Nhận domain event từ `OutboxRelayJob` của các service khác vào `inbox_event`. | Internal Secret (`X-Internal-Token`) |
| **`GET`** | `/api/v1/admin/event-logs` | Xem nhật ký kiểm toán sự kiện (Audit Log theo SRS 3.2.1). | Role `ADMIN`, `SUPER_ADMIN` |
| **`GET`** | `/actuator/health` | Kiểm tra sức khỏe service, kết nối DB, Redis, Relay Worker. | Public / Prometheus scraper |

---

## 9. Lộ trình Triển khai Tinh gọn (3 Sprints ~ 3 Tuần)

Thay vì kéo dài 9.5 tuần như dự thảo ban đầu, kế hoạch được tinh chỉnh thành 3 sprint tập trung bám sát tiến độ học kỳ:

```
Sprint 1: Nền tảng & In-App Real-time (WebSocket)
┌────────────────────────────────────────────────────────────────────────┐
│ - Tạo migration V2 (notification_template, user_contact).               │
│ - Implement POST /api/v1/internal/events -> ghi inbox_event.           │
│ - Setup Spring STOMP WebSocket + Redis ticket auth + Redis Pub/Sub.    │
│ - Implement APIs: lấy danh sách thông báo, badge unread, đánh dấu đọc.  │
│ - Kịch bản nghiệm thu: Đặt bid trong auction-service -> nhận ngay       │
│   thông báo Outbid trên browser của đối thủ trong vòng <= 1 giây.     │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
Sprint 2: Email Pipeline & Quản lý Preferences
┌────────────────────────────────────────────────────────────────────────┐
│ - Tích hợp JavaMailSender + Thymeleaf HTML Email templates.            │
│ - Tự động đồng bộ user_contact từ event user.registered.v1.            │
│ - Implement Decision Engine: kiểm tra preference vs mandatory rule.     │
│ - Xử lý Retry Worker theo lịch trình backoff (1m -> 5m -> 15m).         │
│ - Kịch bản nghiệm thu: User đăng ký -> nhận mail Welcome; Order tạo -> │
│   nhận mail xác nhận dù user có tắt preference.                        │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
Sprint 3: Kiểm thử Tự động, CI/CD & Hoàn thiện
┌────────────────────────────────────────────────────────────────────────┐
│ - Viết Unit test đạt coverage >= 70% theo yêu cầu SRS.                 │
│ - Tạo script kiểm thử tích hợp integration-test/notification.sh.       │
│ - Đăng ký runner e2e-notification vào compose.yaml và GitLab CI/CD.    │
│ - Kiểm tra kịch bản phục hồi lỗi (Fault Tolerance) khi Redis/DB ngắt.  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 10. Chiến lược Kiểm thử Tự động & Tích hợp Hệ thống (Testing Framework)

Tuân thủ trực tiếp khung kiểm thử [Local Workflow Testing Framework](file:///d:/1.%20FPT%20Document/Sem6/Project/nexus-ecommerce-auction/docs/workflow-testing.md) của dự án:

1. **Unit Testing:**
   - Đạt độ bao phủ kiểm thử $\ge 70\%$ dòng mã (SRS requirement).
   - Kiểm thử kỹ các ca: Preference Decision Engine (luật bắt buộc với đơn hàng/thanh toán), logic render template Thymeleaf, giải thuật phân loại lỗi retryable vs non-retryable.
2. **Integration Testing:**
   - Dùng `@SpringBootTest` kết hợp `@AutoConfigureMockMvc` và PostgreSQL test container để test xử lý `inbox_event` chống trùng lặp (Idempotency).
3. **Workflow E2E Testing:**
   - Tạo file `integration-test/notification.sh`:
     - Test gọi API lấy ticket WebSocket.
     - Test gửi event giả lập `auction.bid.placed.v1` vào internal endpoint.
     - Kiểm tra notification được lưu vào DB và unread count tăng lên 1.
   - Đăng ký vào `script.ps1` và `script.sh` để dev có thể chạy nhanh:
     ```powershell
     .\script.ps1 test notification
     ```
   - Tích hợp vào `.gitlab-ci.yml` tại job `e2e:notification`.

---

## 📌 Kết luận & Ghi nhớ
Kế hoạch này là **kim chỉ nam kỹ thuật chuẩn xác duy nhất** cho toàn bộ quá trình lập trình và tích hợp `notification-service`. Mọi thành viên và trợ lý AI khi làm việc với `notification-service` sẽ căn cứ vào tài liệu này để đảm bảo tính nhất quán tuyệt đối về kiến trúc, cơ sở dữ liệu và hợp đồng giao tiếp giữa các dịch vụ trong Project Nexus.
