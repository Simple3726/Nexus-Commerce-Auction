package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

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
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CategoryMappingRequestMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    @Order(1)
    void v9MigratesSuccessfullyAfterV1ToV8AndBackfillsSeedMappings() throws SQLException {
        migrateTo(null);

        // V8 seeds 2 approved store categories:
        // '38f6fc85-5060-4e71-bfec-7754443e1001' and '38f6fc85-5060-4e71-bfec-7754443e1002'
        UUID seedStore1 = UUID.fromString("38f6fc85-5060-4e71-bfec-7754443e1001");
        UUID seedStore2 = UUID.fromString("38f6fc85-5060-4e71-bfec-7754443e1002");

        UUID currentReq1 = queryUuid("""
                SELECT current_request_id
                FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, seedStore1);
        assertThat(currentReq1).isNotNull();

        UUID currentReq2 = queryUuid("""
                SELECT current_request_id
                FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, seedStore2);
        assertThat(currentReq2).isNotNull();
        assertThat(currentReq1).isNotEqualTo(currentReq2);

        // Check backfilled request 1
        assertThat(queryString("""
                SELECT status
                FROM catalog_svc.category_mapping_requests
                WHERE id = ? AND store_category_id = ?
                """, currentReq1, seedStore1)).isEqualTo("APPROVED");

        assertThat(queryString("""
                SELECT review_reason
                FROM catalog_svc.category_mapping_requests
                WHERE id = ?
                """, currentReq1)).isEqualTo("Pre-approved seed store category for active seller testing");

        // Total mapping requests should be at least 2 from V8
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.category_mapping_requests")).isGreaterThanOrEqualTo(2);
    }

    @Test
    @Order(2)
    void backfillHandlesPendingApprovedAndRejectedMappings() throws SQLException {
        migrateTo(MigrationVersion.fromVersion("8"));

        UUID globalCategory = createGlobalCategory();
        UUID sellerId = UUID.randomUUID();

        // 1. Synthetic PENDING mapping before V9 (in single transaction for V6 trigger)
        UUID storePending = UUID.randomUUID();
        inTransaction(conn -> {
            insertCategory(conn, storePending, null, "pending-backfill", 1, "STORE", sellerId);
            try (PreparedStatement stmt = conn.prepareStatement("""
                    INSERT INTO catalog_svc.store_category_global_mappings
                        (store_category_id, global_category_id, status, requested_by, requested_at, request_reason)
                    VALUES (?, ?, 'PENDING', ?, CURRENT_TIMESTAMP, 'Please map pending')
                    """)) {
                stmt.setObject(1, storePending);
                stmt.setObject(2, globalCategory);
                stmt.setObject(3, sellerId);
                stmt.executeUpdate();
            }
        });

        // 2. Synthetic REJECTED mapping before V9
        UUID storeRejected = UUID.randomUUID();
        inTransaction(conn -> {
            insertCategory(conn, storeRejected, null, "rejected-backfill", 1, "STORE", sellerId);
            try (PreparedStatement stmt = conn.prepareStatement("""
                    INSERT INTO catalog_svc.store_category_global_mappings
                        (store_category_id, global_category_id, status, requested_by, requested_at,
                         reviewed_by, reviewed_at, review_reason)
                    VALUES (?, ?, 'REJECTED', ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 'Rejected reason')
                    """)) {
                stmt.setObject(1, storeRejected);
                stmt.setObject(2, globalCategory);
                stmt.setObject(3, sellerId);
                stmt.setObject(4, UUID.randomUUID());
                stmt.executeUpdate();
            }
        });

        // Migrate to V9
        migrateTo(null);

        // Verify PENDING backfill
        UUID pendingReqId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?
                """, storePending);
        assertThat(pendingReqId).isNotNull();
        assertThat(queryString("""
                SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?
                """, pendingReqId)).isEqualTo("PENDING");
        assertThat(queryString("""
                SELECT request_reason FROM catalog_svc.category_mapping_requests WHERE id = ?
                """, pendingReqId)).isEqualTo("Please map pending");

        // Verify REJECTED backfill
        UUID rejectedReqId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?
                """, storeRejected);
        assertThat(rejectedReqId).isNotNull();
        assertThat(queryString("""
                SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?
                """, rejectedReqId)).isEqualTo("REJECTED");
        assertThat(queryString("""
                SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?
                """, rejectedReqId)).isEqualTo("Rejected reason");
    }

    @Test
    @Order(3)
    void partialUniqueIndexAllowsOnlyOnePendingRequestPerStoreCategory() throws SQLException {
        migrateTo(null);
        UUID globalCategory = createGlobalCategory();
        UUID sellerId = UUID.randomUUID();
        UUID storeCategory = createStoreCategoryMapped(globalCategory, sellerId, "single-pending");

        // The initial mapping created a PENDING request via fallback trigger
        UUID currentReq = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?
                """, storeCategory);
        assertThat(currentReq).isNotNull();

        // Attempting to insert a second PENDING request for same store_category_id must fail
        UUID req2 = UUID.randomUUID();
        assertThatThrownBy(() -> execute("""
                INSERT INTO catalog_svc.category_mapping_requests
                    (id, store_category_id, global_category_id, status, requested_by, requested_at)
                VALUES (?, ?, ?, 'PENDING', ?, CURRENT_TIMESTAMP)
                """, req2, storeCategory, globalCategory, sellerId))
                .isInstanceOf(SQLException.class);

        // After rejecting currentReq, a new PENDING request can be inserted
        execute("""
                UPDATE catalog_svc.category_mapping_requests
                SET status = 'REJECTED', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, review_reason = 'Not acceptable'
                WHERE id = ?
                """, UUID.randomUUID(), currentReq);

        // Now inserting req2 PENDING must succeed
        execute("""
                INSERT INTO catalog_svc.category_mapping_requests
                    (id, store_category_id, global_category_id, status, requested_by, requested_at)
                VALUES (?, ?, ?, 'PENDING', ?, CURRENT_TIMESTAMP)
                """, req2, storeCategory, globalCategory, sellerId);

        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.category_mapping_requests
                WHERE store_category_id = ?
                """, storeCategory)).isEqualTo(2);
    }

    @Test
    @Order(4)
    void compositeForeignKeyRejectsMismatchedStoreCategoryRequest() throws SQLException {
        migrateTo(null);
        UUID globalCategory = createGlobalCategory();
        UUID sellerId = UUID.randomUUID();
        UUID storeA = createStoreCategoryMapped(globalCategory, sellerId, "store-a");
        UUID storeB = createStoreCategoryMapped(globalCategory, sellerId, "store-b");

        UUID reqA = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?
                """, storeA);

        // Attempting to set storeB's current_request_id to reqA (which belongs to storeA) must fail FK constraint
        assertThatThrownBy(() -> execute("""
                UPDATE catalog_svc.store_category_global_mappings
                SET current_request_id = ?
                WHERE store_category_id = ?
                """, reqA, storeB))
                .isInstanceOf(SQLException.class);
    }

    @Test
    @Order(5)
    void fallbackTriggerGeneratesRequestWhenCurrentRequestIdOmitted() throws SQLException {
        migrateTo(null);
        UUID globalCategory = createGlobalCategory();
        UUID sellerId = UUID.randomUUID();
        UUID storeCategory = createStoreCategoryMapped(globalCategory, sellerId, "fallback-test");

        UUID autoGeneratedReqId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategory);
        assertThat(autoGeneratedReqId).isNotNull();

        assertThat(queryString("""
                SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?
                """, autoGeneratedReqId)).isEqualTo("PENDING");
    }

    private UUID createGlobalCategory() throws SQLException {
        UUID id = UUID.randomUUID();
        execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope)
                VALUES (?, ?, 1, 'ACTIVE', 'GLOBAL')
                """, id, "global-" + UUID.randomUUID());
        return id;
    }

    private UUID createStoreCategoryMapped(UUID globalCategory, UUID sellerId, String name) throws SQLException {
        UUID storeCategoryId = UUID.randomUUID();
        inTransaction(conn -> {
            insertCategory(conn, storeCategoryId, null, name + "-" + UUID.randomUUID(), 1, "STORE", sellerId);
            try (PreparedStatement stmt = conn.prepareStatement("""
                    INSERT INTO catalog_svc.store_category_global_mappings
                        (store_category_id, global_category_id, requested_by)
                    VALUES (?, ?, ?)
                    """)) {
                stmt.setObject(1, storeCategoryId);
                stmt.setObject(2, globalCategory);
                stmt.setObject(3, sellerId);
                stmt.executeUpdate();
            }
        });
        return storeCategoryId;
    }

    private void insertCategory(Connection conn, UUID id, UUID parentId, String name, int level, String scope, UUID sellerId)
            throws SQLException {
        try (PreparedStatement stmt = conn.prepareStatement("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope, seller_id)
                VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)
                """)) {
            stmt.setObject(1, id);
            stmt.setObject(2, parentId);
            stmt.setString(3, name);
            stmt.setInt(4, level);
            stmt.setString(5, scope);
            stmt.setObject(6, sellerId);
            stmt.executeUpdate();
        }
    }

    private void inTransaction(SqlWork work) throws SQLException {
        try (Connection conn = newConnection()) {
            conn.setAutoCommit(false);
            try {
                work.execute(conn);
                conn.commit();
            } catch (SQLException | RuntimeException e) {
                conn.rollback();
                throw e;
            }
        }
    }

    private void migrateTo(MigrationVersion target) {
        var builder = Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas("catalog_svc")
                .defaultSchema("catalog_svc")
                .locations("classpath:db/migration");
        if (target != null) {
            builder.target(target);
        }
        builder.load().migrate();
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

    private UUID queryUuid(String sql, Object... parameters) throws SQLException {
        try (Connection connection = newConnection(); PreparedStatement statement = connection.prepareStatement(sql)) {
            bind(statement, parameters);
            try (ResultSet resultSet = statement.executeQuery()) {
                assertThat(resultSet.next()).isTrue();
                return resultSet.getObject(1, UUID.class);
            }
        }
    }

    private String queryString(String sql, Object... parameters) throws SQLException {
        try (Connection connection = newConnection(); PreparedStatement statement = connection.prepareStatement(sql)) {
            bind(statement, parameters);
            try (ResultSet resultSet = statement.executeQuery()) {
                assertThat(resultSet.next()).isTrue();
                return resultSet.getString(1);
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

    @FunctionalInterface
    private interface SqlWork {
        void execute(Connection connection) throws SQLException;
    }
}
