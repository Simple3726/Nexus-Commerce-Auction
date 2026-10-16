package com.nexus.user.application.port;

/**
 * Port (interface) để application layer phát Domain Event mà không biết đến
 * cơ chế lưu trữ cụ thể (Outbox table, Message Broker, v.v.).
 *
 * Tại sao cần interface thay vì gọi JdbcTemplate thẳng?
 *   → Clean Architecture: application layer KHÔNG được phụ thuộc vào infrastructure.
 *   → Dễ mock trong unit test (chỉ cần mock interface này, không cần DB thật).
 *   → Dễ swap implementation (vd: từ Outbox → Kafka) mà không đụng vào business logic.
 *
 * Implementation: {@link com.nexus.user.infrastructure.event.OutboxEventPublisher}
 */
public interface DomainEventPublisher {

    /**
     * Ghi domain event vào kênh phát tán (Outbox table) trong cùng transaction với caller.
     *
     * @param aggregateType Loại aggregate phát sinh event (vd: "USER")
     * @param aggregateId   ID của aggregate (vd: userId dạng UUID string)
     * @param eventType     Tên event theo chuẩn dot-notation (vd: "user.registered.v1")
     * @param payload       Object sẽ được serialize thành JSON và lưu vào cột payload JSONB
     */
    void publish(String aggregateType, String aggregateId, String eventType, Object payload);
}
