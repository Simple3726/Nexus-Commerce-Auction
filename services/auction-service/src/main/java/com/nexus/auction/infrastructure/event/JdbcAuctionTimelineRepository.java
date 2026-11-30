package com.nexus.auction.infrastructure.event;

import com.nexus.auction.application.port.out.AuctionTimelineRepository;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcAuctionTimelineRepository implements AuctionTimelineRepository {
    private static final String FILTER = """
            FROM outbox_event
            WHERE UPPER(aggregate_type) = 'AUCTION' AND aggregate_id = ?
              AND event_type LIKE 'auction.%'
              AND (CAST(? AS varchar) IS NULL OR event_type = ?)
            """;

    private final JdbcTemplate jdbc;

    public JdbcAuctionTimelineRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Page<Entry> find(UUID auctionId, String type, Pageable pageable) {
        String filterType = type == null || type.isBlank() ? null : type;
        var entries = jdbc.query("""
                SELECT id, event_type, created_at,
                       COALESCE(payload->>'cancelledBy', payload->>'cancelled_by',
                                CASE WHEN event_type = 'auction.created.v1'
                                     THEN COALESCE(payload->>'sellerId', payload->>'seller_id') END,
                                payload->>'buyerId', payload->>'buyer_id') AS actor_id,
                       COALESCE(payload->>'cancelReason', payload->>'cancel_reason',
                                payload->>'failReason', payload->>'fail_reason', payload->>'reason') AS reason,
                       COALESCE(payload->>'orderId', payload->>'order_id') AS order_id
                """ + FILTER + " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (rs, row) -> new Entry(rs.getObject("id", UUID.class), rs.getString("event_type"),
                        rs.getTimestamp("created_at").toInstant(), rs.getString("actor_id"),
                        rs.getString("reason"), rs.getString("order_id")),
                auctionId, filterType, filterType, pageable.getPageSize(), pageable.getOffset());
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FILTER, Long.class, auctionId, filterType, filterType);
        return new PageImpl<>(entries, pageable, total);
    }
}
