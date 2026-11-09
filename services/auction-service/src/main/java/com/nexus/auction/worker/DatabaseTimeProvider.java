package com.nexus.auction.worker;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Cung cấp thời gian chuẩn trực tiếp từ đồng hồ PostgreSQL (SELECT CURRENT_TIMESTAMP)
 * theo yêu cầu E2 (DB Clock Sync) để triệt tiêu hiện tượng lệch đồng hồ (Clock Drift) giữa nhiều instance.
 */
@Component
public class DatabaseTimeProvider {

    private final JdbcTemplate jdbcTemplate;
    private final Clock fallbackClock;

    public DatabaseTimeProvider(Clock fallbackClock) {
        this(null, fallbackClock);
    }

    @Autowired
    public DatabaseTimeProvider(JdbcTemplate jdbcTemplate, Clock fallbackClock) {
        this.jdbcTemplate = jdbcTemplate;
        this.fallbackClock = fallbackClock != null ? fallbackClock : Clock.systemUTC();
    }

    public Instant now() {
        if (jdbcTemplate != null) {
            try {
                Timestamp ts = jdbcTemplate.queryForObject("SELECT CURRENT_TIMESTAMP", Timestamp.class);
                if (ts != null) {
                    return ts.toInstant();
                }
            } catch (Exception ignored) {
                // Fallback sang đồng hồ UTC của hệ thống khi chạy unit test không có DB
            }
        }
        return Instant.now(fallbackClock);
    }
}
