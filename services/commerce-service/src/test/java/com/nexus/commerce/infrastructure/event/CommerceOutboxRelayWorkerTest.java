package com.nexus.commerce.infrastructure.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CommerceOutboxRelayWorkerTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private CommerceOutboxRelayWorker worker;

    @BeforeEach
    void setUp() {
        worker = new CommerceOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                "http://localhost:18085",
                "test-token",
                true
        );
    }

    @Test
    void relayPendingEvents_whenDisabled_doesNothing() {
        CommerceOutboxRelayWorker disabledWorker = new CommerceOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                "http://localhost:18085",
                "test-token",
                false
        );

        disabledWorker.relayPendingEvents();

        verify(jdbcTemplate, never()).query(anyString(), any(RowMapper.class));
    }

    @Test
    void relayPendingEvents_whenEmpty_doesNotCallUpdate() {
        when(jdbcTemplate.query(anyString(), any(RowMapper.class))).thenReturn(List.of());

        worker.relayPendingEvents();

        verify(jdbcTemplate, never()).update(contains("UPDATE outbox_event"), any(), any());
    }

    @Test
    void relaySingleEvent_whenClientFails_incrementsRetryCountAndLastError() {
        UUID eventId = UUID.randomUUID();
        CommerceOutboxRelayWorker.CommerceOutboxRecord record = new CommerceOutboxRelayWorker.CommerceOutboxRecord(
                eventId,
                "order.paid.v1",
                "{\"orderId\":\"" + UUID.randomUUID() + "\",\"buyerId\":\"" + UUID.randomUUID() + "\",\"totalAmount\":500000}",
                "trace-comm-1",
                0
        );

        // Client will fail because mock server is not running on 18085 in unit test
        worker.relaySingleEvent(record);

        verify(jdbcTemplate).update(
                contains("SET retry_count = retry_count + 1"),
                anyString(),
                eq(eventId)
        );
    }
}
