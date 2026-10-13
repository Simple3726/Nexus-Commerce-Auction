package com.nexus.user.infrastructure.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.application.port.DomainEventPublisher;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Implement DomainEventPublisher bằng cơ chế Transactional Outbox (ADR-0001, SRS 2.8).
 *
 * ===== TRANSACTIONAL OUTBOX PATTERN =====
 * Vấn đề: Khi user đăng ký, hệ thống cần làm 2 việc:
 *   1. Lưu user vào DB (users table).
 *   2. Gửi event UserRegistered sang Notification Service.
 *
 * Nếu gửi event trực tiếp (HTTP/Kafka call) sau khi lưu DB:
 *   → Service crash sau bước 1, trước bước 2 → User tạo thành công nhưng KHÔNG CÓ email welcome.
 *   → Đây là bài toán "Dual-Write Problem" nổi tiếng trong distributed systems.
 *
 * Giải pháp Outbox:
 *   → Ghi event vào bảng outbox_event TRONG CÙNG database transaction với việc lưu user.
 *   → Cả 2 hoặc không gì cả (ACID). Event không thể bị mất.
 *   → Một OutboxWorker chạy nền sẽ quét outbox_event.published_at IS NULL và relay đến
 *      Notification Service (fire-and-forget với retry).
 *
 * ===== TẠI SAO DÙNG JdbcTemplate THAY VÌ JPA? =====
 *   → INSERT vào outbox phải nằm trong cùng transaction JDBC với JPA.
 *   → JdbcTemplate inject trực tiếp vào DataSource và tham gia vào transaction Spring đang quản lý.
 *   → Đơn giản, không cần tạo thêm Entity cho outbox_event.
 */
@Component
public class OutboxEventPublisher implements DomainEventPublisher {

    private final JdbcTemplate jdbc;
    private final ObjectMapper  mapper; // Jackson – serialize payload thành JSON string

    public OutboxEventPublisher(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc   = jdbc;
        this.mapper = mapper;
    }

    /**
     * Ghi một hàng vào bảng outbox_event trong transaction hiện tại.
     *
     * SQL INSERT:
     *   - id             : UUID mới (chính là eventId, dùng để deduplication ở consumer)
     *   - event_type     : vd "user.registered.v1"
     *   - aggregate_type : vd "USER"
     *   - aggregate_id   : userId (UUID string)
     *   - payload        : JSON string của domain event object, cast sang jsonb trong Postgres
     *   - trace_id       : lấy từ MDC (X-Trace-Id header) để trace xuyên service
     *   - published_at   : NULL (worker relay sẽ set khi gửi xong)
     *
     * Cột published_at IS NULL → event đang chờ được gửi (pending).
     * Index ix_outbox_pending đánh trên điều kiện này để worker query nhanh.
     *
     * @throws IllegalStateException nếu không thể serialize payload (lỗi lập trình, không phải nghiệp vụ)
     */
    @Override
    public void publish(String aggregateType, String aggregateId, String eventType, Object payload) {
        String payloadJson;
        try {
            payloadJson = mapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                "Không thể serialize event payload: " + eventType, e);
        }

        jdbc.update("""
            INSERT INTO outbox_event
                (id, event_type, aggregate_type, aggregate_id, payload, trace_id)
            VALUES
                (?, ?, ?, ?::uuid, ?::jsonb, ?)
            """,
            UUID.randomUUID(),   // id: định danh duy nhất của event row
            eventType,           // event_type
            aggregateType,       // aggregate_type
            aggregateId,         // aggregate_id (cast sang uuid trong Postgres)
            payloadJson,         // payload (cast sang jsonb để Postgres validate JSON)
            org.slf4j.MDC.get(com.nexus.common.logging.TraceIdFilter.MDC_KEY) // trace_id
        );
    }
}
