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
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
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
class StoreCategoryGlobalMappingMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    @Order(1)
    void v6MigratesAfterV1ToV5WithoutInventingLegacyMappings() throws SQLException {
        migrateTo(MigrationVersion.fromVersion("5"));

        UUID legacyStoreCategoryId = UUID.randomUUID();
        UUID legacySellerId = UUID.randomUUID();
        execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope, seller_id)
                VALUES (?, ?, 1, 'ACTIVE', 'STORE', ?)
                """, legacyStoreCategoryId, uniqueName("legacy-store"), legacySellerId);

        migrateTo(null);

        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_mapping_legacy_backlog
                WHERE store_category_id = ?
                """, legacyStoreCategoryId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, legacyStoreCategoryId)).isZero();
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.categories c
                WHERE c.scope IS NULL
                  AND NOT EXISTS (
                      SELECT 1
                      FROM catalog_svc.store_category_global_mappings mapping
                      WHERE mapping.store_category_id = c.id
                         OR mapping.global_category_id = c.id
                  )
                """)).isPositive();
    }

    @Test
    @Order(2)
    void mappingPersistsPendingCurrentStateAndAuditSnapshot() throws SQLException {
        migrateTo(null);
        UUID globalCategoryId = createGlobalRoot();
        UUID storeCategoryId = createStoreRootMappedTo(globalCategoryId, UUID.randomUUID(), "store-root");

        assertThat(queryUuid("""
                SELECT global_category_id
                FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId)).isEqualTo(globalCategoryId);
        assertThat(queryString("""
                SELECT status
                FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId)).isEqualTo("PENDING");
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'INSERT' AND status = 'PENDING'
                """, storeCategoryId)).isEqualTo(1);
    }

    @Test
    @Order(3)
    void rejectsMappingsWithWrongSourceOrTargetScope() throws SQLException {
        migrateTo(null);
        UUID globalCategoryId = createGlobalRoot();
        UUID storeCategoryId = createStoreRootMappedTo(globalCategoryId, UUID.randomUUID(), "store-source");

        assertThatThrownBy(() -> inTransaction(connection ->
                insertMapping(connection, globalCategoryId, storeCategoryId, UUID.randomUUID())
        )).isInstanceOf(SQLException.class);

        UUID otherStoreCategoryId = createStoreRootMappedTo(globalCategoryId, UUID.randomUUID(), "store-target");
        assertThatThrownBy(() -> inTransaction(connection -> {
            deleteMapping(connection, storeCategoryId);
            insertMapping(connection, storeCategoryId, otherStoreCategoryId, UUID.randomUUID());
        })).isInstanceOf(SQLException.class);
    }

    @Test
    @Order(4)
    void oneStoreCategoryCannotHaveMoreThanOneCurrentTargetButManyStoresCanShareGlobalTarget() throws SQLException {
        migrateTo(null);
        UUID globalCategoryId = createGlobalRoot();
        UUID alternativeGlobalCategoryId = createGlobalRoot();
        UUID sellerA = UUID.randomUUID();
        UUID firstStoreCategoryId = createStoreRootMappedTo(globalCategoryId, sellerA, "first-store");

        assertThatThrownBy(() -> inTransaction(connection ->
                insertMapping(connection, firstStoreCategoryId, alternativeGlobalCategoryId, sellerA)
        )).isInstanceOf(SQLException.class);

        UUID secondStoreCategoryId = createStoreRootMappedTo(globalCategoryId, UUID.randomUUID(), "second-store");
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_global_mappings
                WHERE global_category_id = ?
                  AND store_category_id IN (?, ?)
                """, globalCategoryId, firstStoreCategoryId, secondStoreCategoryId)).isEqualTo(2);
    }

    @Test
    @Order(5)
    void acceptsStoreChildMappingsToTheSameOrADescendantGlobalTarget() throws SQLException {
        migrateTo(null);
        UUID globalRootId = createGlobalRoot();
        UUID globalChildId = createGlobalChild(globalRootId, 2);
        UUID sellerId = UUID.randomUUID();
        UUID storeParentId = createStoreRootMappedTo(globalRootId, sellerId, "store-parent");

        UUID sameTargetChildId = createStoreChildMappedTo(
                storeParentId, globalRootId, sellerId, "store-child-same");
        UUID descendantTargetChildId = createStoreChildMappedTo(
                storeParentId, globalChildId, sellerId, "store-child-descendant");

        assertThat(queryUuid("SELECT global_category_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", sameTargetChildId))
                .isEqualTo(globalRootId);
        assertThat(queryUuid("SELECT global_category_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", descendantTargetChildId))
                .isEqualTo(globalChildId);
    }

    @Test
    @Order(6)
    void rejectsStoreChildMappingToAnUnrelatedGlobalBranch() throws SQLException {
        migrateTo(null);
        UUID globalRootId = createGlobalRoot();
        UUID unrelatedGlobalRootId = createGlobalRoot();
        UUID sellerId = UUID.randomUUID();
        UUID storeParentId = createStoreRootMappedTo(globalRootId, sellerId, "store-parent-off-branch");

        assertThatThrownBy(() -> inTransaction(connection -> {
            UUID childId = UUID.randomUUID();
            insertCategory(connection, childId, storeParentId, 2, "STORE", sellerId, "store-child-off-branch");
            insertMapping(connection, childId, unrelatedGlobalRootId, sellerId);
        })).isInstanceOf(SQLException.class);
    }

    @Test
    @Order(7)
    void persistsReviewStatesAndAuditHistory() throws SQLException {
        migrateTo(null);
        UUID globalCategoryId = createGlobalRoot();
        UUID storeCategoryId = createStoreRootMappedTo(globalCategoryId, UUID.randomUUID(), "review-store");
        UUID adminId = UUID.randomUUID();
        Instant reviewedAt = Instant.now();

        execute("""
                UPDATE catalog_svc.store_category_global_mappings
                SET status = 'APPROVED', reviewed_by = ?, reviewed_at = ?, review_reason = ?
                WHERE store_category_id = ?
                """, adminId, reviewedAt, "Approved after category review", storeCategoryId);
        execute("""
                UPDATE catalog_svc.store_category_global_mappings
                SET status = 'REJECTED', reviewed_by = ?, reviewed_at = ?, review_reason = ?
                WHERE store_category_id = ?
                """, adminId, Instant.now(), "Rejected after later review", storeCategoryId);

        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo("REJECTED");
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ?
                """, storeCategoryId)).isEqualTo(3);
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ?
                  AND status = 'APPROVED'
                  AND reviewed_by = ?
                  AND review_reason = ?
                """, storeCategoryId, adminId, "Approved after category review")).isEqualTo(1);

        assertThatThrownBy(() -> execute("""
                UPDATE catalog_svc.store_category_global_mappings
                SET status = 'APPROVED', reviewed_by = NULL, reviewed_at = NULL, review_reason = NULL
                WHERE store_category_id = ?
                """, storeCategoryId)).isInstanceOf(SQLException.class);
    }

    @Test
    @Order(8)
    void rejectsCategoryHierarchyUpdatesThatWouldInvalidateExistingMapping() throws SQLException {
        migrateTo(null);
        UUID globalRootId = createGlobalRoot();
        UUID globalChildId = createGlobalChild(globalRootId, 2);
        createStoreRootMappedTo(globalChildId, UUID.randomUUID(), "cycle-protected-store");

        assertThatThrownBy(() -> execute("UPDATE catalog_svc.categories SET parent_id = ? WHERE id = ?",
                globalChildId, globalRootId)).isInstanceOf(SQLException.class);
    }

    @Test
    @Order(9)
    void concurrentParentAndChildTargetUpdatesCannotCommitAnInvalidBranch() throws Exception {
        migrateTo(null);
        UUID globalRootId = createGlobalRoot();
        UUID globalChildId = createGlobalChild(globalRootId, 2);
        UUID sellerId = UUID.randomUUID();
        UUID storeParentId = createStoreRootMappedTo(globalRootId, sellerId, "concurrent-parent");
        UUID storeChildId = createStoreChildMappedTo(storeParentId, globalRootId, sellerId, "concurrent-child");

        CountDownLatch readyToCommit = new CountDownLatch(2);
        CountDownLatch commitTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> parentResult = executor.submit(concurrentTargetUpdate(
                    storeParentId, globalChildId, readyToCommit, commitTogether));
            Future<Throwable> childResult = executor.submit(concurrentTargetUpdate(
                    storeChildId, globalChildId, readyToCommit, commitTogether));

            assertThat(readyToCommit.await(10, TimeUnit.SECONDS)).isTrue();
            commitTogether.countDown();

            assertThat(childResult.get(10, TimeUnit.SECONDS)).isNull();
            Throwable parentFailure = parentResult.get(10, TimeUnit.SECONDS);
            assertThat(parentFailure == null || parentFailure instanceof SQLException).isTrue();

            UUID persistedParentTarget = queryUuid("""
                    SELECT global_category_id FROM catalog_svc.store_category_global_mappings
                    WHERE store_category_id = ?
                    """, storeParentId);
            UUID persistedChildTarget = queryUuid("""
                    SELECT global_category_id FROM catalog_svc.store_category_global_mappings
                    WHERE store_category_id = ?
                    """, storeChildId);
            assertThat(persistedParentTarget).isIn(globalRootId, globalChildId);
            assertThat(persistedChildTarget).isEqualTo(globalChildId);
            assertThat(isSameOrDescendant(persistedChildTarget, persistedParentTarget)).isTrue();
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @Order(10)
    void storeCategoryNamedOtherUsesTheSameMappingModelWithoutSpecialCase() throws SQLException {
        migrateTo(null);
        UUID globalOtherId = createGlobalRootWithName("Other");
        UUID storeOtherId = createStoreRootMappedTo(globalOtherId, UUID.randomUUID(), "Other");

        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeOtherId))
                .isEqualTo("PENDING");
        assertThat(queryUuid("SELECT global_category_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeOtherId))
                .isEqualTo(globalOtherId);
    }

    private Callable<Throwable> concurrentTargetUpdate(
            UUID storeCategoryId,
            UUID globalCategoryId,
            CountDownLatch readyToCommit,
            CountDownLatch commitTogether
    ) {
        return () -> {
            try (Connection connection = newConnection()) {
                connection.setAutoCommit(false);
                try (PreparedStatement statement = connection.prepareStatement("""
                        UPDATE catalog_svc.store_category_global_mappings
                        SET global_category_id = ?
                        WHERE store_category_id = ?
                        """)) {
                    statement.setObject(1, globalCategoryId);
                    statement.setObject(2, storeCategoryId);
                    statement.executeUpdate();
                }
                readyToCommit.countDown();
                if (!commitTogether.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timed out waiting for concurrent mapping update");
                }
                connection.commit();
                return null;
            } catch (Throwable throwable) {
                return throwable;
            }
        };
    }

    private UUID createGlobalRoot() throws SQLException {
        return createGlobalRootWithName(uniqueName("global-root"));
    }

    private UUID createGlobalRootWithName(String name) throws SQLException {
        UUID categoryId = UUID.randomUUID();
        execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope)
                VALUES (?, ?, 1, 'ACTIVE', 'GLOBAL')
                """, categoryId, name);
        return categoryId;
    }

    private UUID createGlobalChild(UUID parentId, int level) throws SQLException {
        UUID categoryId = UUID.randomUUID();
        execute("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope)
                VALUES (?, ?, ?, ?, 'ACTIVE', 'GLOBAL')
                """, categoryId, parentId, uniqueName("global-child"), level);
        return categoryId;
    }

    private UUID createStoreRootMappedTo(UUID globalCategoryId, UUID sellerId, String name) throws SQLException {
        UUID storeCategoryId = UUID.randomUUID();
        inTransaction(connection -> {
            insertCategory(connection, storeCategoryId, null, 1, "STORE", sellerId, name);
            insertMapping(connection, storeCategoryId, globalCategoryId, sellerId);
        });
        return storeCategoryId;
    }

    private UUID createStoreChildMappedTo(UUID parentId, UUID globalCategoryId, UUID sellerId, String name)
            throws SQLException {
        UUID storeCategoryId = UUID.randomUUID();
        inTransaction(connection -> {
            insertCategory(connection, storeCategoryId, parentId, 2, "STORE", sellerId, name);
            insertMapping(connection, storeCategoryId, globalCategoryId, sellerId);
        });
        return storeCategoryId;
    }

    private void insertCategory(
            Connection connection,
            UUID categoryId,
            UUID parentId,
            int level,
            String scope,
            UUID sellerId,
            String name
    ) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope, seller_id)
                VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)
                """)) {
            statement.setObject(1, categoryId);
            statement.setObject(2, parentId);
            statement.setString(3, uniqueName(name));
            statement.setInt(4, level);
            statement.setString(5, scope);
            statement.setObject(6, sellerId);
            statement.executeUpdate();
        }
    }

    private void insertMapping(Connection connection, UUID storeCategoryId, UUID globalCategoryId, UUID requestedBy)
            throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement("""
                INSERT INTO catalog_svc.store_category_global_mappings
                    (store_category_id, global_category_id, requested_by)
                VALUES (?, ?, ?)
                """)) {
            statement.setObject(1, storeCategoryId);
            statement.setObject(2, globalCategoryId);
            statement.setObject(3, requestedBy);
            statement.executeUpdate();
        }
    }

    private void deleteMapping(Connection connection, UUID storeCategoryId) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement("""
                DELETE FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """)) {
            statement.setObject(1, storeCategoryId);
            statement.executeUpdate();
        }
    }

    private boolean isSameOrDescendant(UUID descendantId, UUID ancestorId) throws SQLException {
        return count("""
                WITH RECURSIVE lineage (id, parent_id, path) AS (
                    SELECT id, parent_id, ARRAY[id]::uuid[]
                    FROM catalog_svc.categories
                    WHERE id = ?
                    UNION ALL
                    SELECT parent.id, parent.parent_id, lineage.path || parent.id
                    FROM lineage
                    JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    WHERE NOT parent.id = ANY(lineage.path)
                )
                SELECT COUNT(*) FROM lineage WHERE id = ?
                """, descendantId, ancestorId) == 1;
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

    private void inTransaction(SqlWork work) throws SQLException {
        try (Connection connection = newConnection()) {
            connection.setAutoCommit(false);
            try {
                work.execute(connection);
                connection.commit();
            } catch (SQLException | RuntimeException exception) {
                connection.rollback();
                throw exception;
            }
        }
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

    private String uniqueName(String prefix) {
        return prefix + '-' + UUID.randomUUID();
    }

    @FunctionalInterface
    private interface SqlWork {
        void execute(Connection connection) throws SQLException;
    }
}
