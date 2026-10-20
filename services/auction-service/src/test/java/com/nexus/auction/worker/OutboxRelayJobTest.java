package com.nexus.auction.worker;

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
class OutboxRelayJobTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private OutboxRelayJob relayJob;

    @BeforeEach
    void setUp() {
        relayJob = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                "http://localhost:18085",
                "test-token",
                true
        );
    }

    @Test
    void relay_whenDisabled_doesNothing() {
        OutboxRelayJob disabledJob = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                "http://localhost:18085",
                "test-token",
                false
        );

        disabledJob.relay();

        verify(jdbcTemplate, never()).query(anyString(), any(RowMapper.class));
    }

    @Test
    void relay_whenEmpty_doesNotCallUpdate() {
        when(jdbcTemplate.query(anyString(), any(RowMapper.class))).thenReturn(List.of());

        relayJob.relay();

        verify(jdbcTemplate, never()).update(contains("UPDATE outbox_event"), any(), any());
    }

    @Test
    void relaySingleEvent_whenClientFails_incrementsRetryCountAndLastError() {
        UUID eventId = UUID.randomUUID();
        OutboxRelayJob.AuctionOutboxRecord record = new OutboxRelayJob.AuctionOutboxRecord(
                eventId,
                "auction.bid.placed.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"amount\":1000000}",
                "trace-1",
                0
        );

        relayJob.relaySingleEvent(record);

        verify(jdbcTemplate).update(
                contains("SET retry_count = retry_count + 1"),
                anyString(),
                eq(eventId)
        );
    }
}
