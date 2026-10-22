package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class ProductHideMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    void v7AddsAtomicProductHideStateAndTransitionAuditAfterV1ToV6() throws SQLException {
        migrateTo(MigrationVersion.fromVersion("6"));
        UUID categoryId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        Instant hiddenAt = Instant.parse("2026-10-17T00:00:00Z");
        Instant unhiddenAt = Instant.parse("2026-10-17T00:05:00Z");

        execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope)
                VALUES (?, 'global-category-for-product-hide', 1, 'ACTIVE', 'GLOBAL')
                """, categoryId);
        execute("""
                INSERT INTO catalog_svc.products
                    (id, category_id, seller_id, name, condition, display_price, currency, is_auction_enabled, status)
                VALUES (?, ?, ?, 'moderated-product', 'NEW', 100000, 'VND', FALSE, 'ACTIVE')
                """, productId, categoryId, sellerId);

        migrateTo(null);

        execute("""
                INSERT INTO catalog_svc.product_hide_states
                    (product_id, is_hidden, hidden_by, hidden_at, hide_reason)
                VALUES (?, TRUE, ?, ?, 'unsafe listing')
                """, productId, adminId, hiddenAt);
        execute("""
                UPDATE catalog_svc.product_hide_states
                SET is_hidden = FALSE,
                    unhidden_by = ?,
                    unhidden_at = ?,
                    unhide_reason = 'review complete',
                    version = 1
                WHERE product_id = ?
                """, adminId, unhiddenAt, productId);

        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.flyway_schema_history
                WHERE version = '7' AND success
                """)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.product_hide_audit
                WHERE product_id = ? AND event_type = 'HIDE' AND actor_id = ? AND reason = 'unsafe listing'
                """, productId, adminId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.product_hide_audit
                WHERE product_id = ? AND event_type = 'UNHIDE' AND actor_id = ? AND reason = 'review complete'
                """, productId, adminId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.product_hide_states
                WHERE product_id = ? AND is_hidden = FALSE AND version = 1
                """, productId)).isEqualTo(1);
    }

    private void migrateTo(MigrationVersion target) {
        var configuration = Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas("catalog_svc")
                .defaultSchema("catalog_svc")
                .locations("classpath:db/migration");
        if (target != null) {
            configuration.target(target);
        }
        configuration.load().migrate();
    }

    private void execute(String sql, Object... parameters) throws SQLException {
        try (Connection connection = newConnection(); PreparedStatement statement = connection.prepareStatement(sql)) {
            bind(statement, parameters);
            statement.executeUpdate();
        }
    }

    private long count(String sql, Object... parameters) throws SQLException {
        try (Connection connection = newConnection(); PreparedStatement statement = connection.prepareStatement(sql)) {
            bind(statement, parameters);
            try (ResultSet resultSet = statement.executeQuery()) {
                resultSet.next();
                return resultSet.getLong(1);
            }
        }
    }

    private Connection newConnection() throws SQLException {
        return DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
    }

    private void bind(PreparedStatement statement, Object... parameters) throws SQLException {
        for (int index = 0; index < parameters.length; index++) {
            Object parameter = parameters[index];
            if (parameter instanceof Instant instant) {
                statement.setObject(index + 1, OffsetDateTime.ofInstant(instant, ZoneOffset.UTC));
            } else {
                statement.setObject(index + 1, parameter);
            }
        }
    }
}
