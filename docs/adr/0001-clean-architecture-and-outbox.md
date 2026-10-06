# ADR-0001: Clean/Hexagonal architecture + Transactional Outbox
- Bối cảnh: SRS 5.6 yêu cầu clean architecture + DDD; kiến trúc không dùng RabbitMQ.
- Quyết định: mỗi service chia domain / application / infrastructure / interfaces; event phát qua bảng outbox + worker relay.
- Hệ quả: không mất event khi restart (SRS 5.2), eventual consistency cho notification.
