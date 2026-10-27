# Notification Service

Nexus Notification Microservice (Email, In-App Web Real-time Push via WebSocket).

- **Kế hoạch triển khai & Thiết kế chi tiết:** Xem [Kế hoạch Triển khai Notification Service (docs/notification-service-plan.md)](../../docs/notification-service-plan.md)
- **Cơ sở dữ liệu:** Schema `notification_svc` trong PostgreSQL (quản lý qua Flyway migrations).
- **Cơ chế Event:** Transactional Inbox (`inbox_event`) nhận sự kiện từ các microservice khác qua `outbox_event` relay / internal API.
- **Port:** `8085` (Chạy local/E2E: `18085`).
