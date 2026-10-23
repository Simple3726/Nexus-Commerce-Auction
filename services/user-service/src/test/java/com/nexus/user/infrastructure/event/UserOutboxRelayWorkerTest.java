package com.nexus.user.infrastructure.event;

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
class UserOutboxRelayWorkerTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private UserOutboxRelayWorker worker;

    @BeforeEach
    void setUp() {
        worker = new UserOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                "http://localhost:18085",
                "test-token",
                true
        );
    }

    @Test
    void relayPendingEvents_whenDisabled_doesNothing() {
        UserOutboxRelayWorker disabledWorker = new UserOutboxRelayWorker(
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
        UserOutboxRelayWorker.OutboxEventRecord record = new UserOutboxRelayWorker.OutboxEventRecord(
                eventId,
                "user.password-reset-requested.v1",
                "{\"userId\":\"" + UUID.randomUUID() + "\",\"email\":\"test@nexus.vn\",\"resetCode\":\"123456\"}",
                "trace-1",
                0
        );

        // Client will fail because http://localhost:18085 is not running in unit test
        worker.relaySingleEvent(record);

        verify(jdbcTemplate).update(
                contains("SET retry_count = retry_count + 1"),
                anyString(),
                eq(eventId)
        );
    }
}
