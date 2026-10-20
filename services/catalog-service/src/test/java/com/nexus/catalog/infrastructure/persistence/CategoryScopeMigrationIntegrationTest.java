package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class CategoryScopeMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    void v5PreservesLegacyRowsButEnforcesContextForNewCategoryTrees() throws SQLException {
        Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas("catalog_svc")
                .defaultSchema("catalog_svc")
                .locations("classpath:db/migration")
                .load()
                .migrate();

        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE scope IS NULL AND seller_id IS NULL"))
                .isPositive();
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.category_legacy_scope_backlog"))
                .isEqualTo(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE scope IS NULL"));

        assertThatThrownBy(() -> execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status)
                VALUES ('10000000-0000-4000-8000-000000000001', 'Unclassified new category', 1, 'ACTIVE')
                """))
                .isInstanceOf(SQLException.class);

        execute("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope)
                VALUES ('10000000-0000-4000-8000-000000000002', 'Global root', 1, 'ACTIVE', 'GLOBAL')
                """);
        executeInTransaction(
                """
                INSERT INTO catalog_svc.categories (id, name, level, status, scope, seller_id)
                VALUES ('10000000-0000-4000-8000-000000000003', 'Store root', 1, 'ACTIVE', 'STORE',
                        '20000000-0000-4000-8000-000000000001')
                """,
                """
                INSERT INTO catalog_svc.store_category_global_mappings
                    (store_category_id, global_category_id, requested_by)
                VALUES ('10000000-0000-4000-8000-000000000003',
                        '10000000-0000-4000-8000-000000000002',
                        '20000000-0000-4000-8000-000000000001')
                """
        );
        executeInTransaction(
                """
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope, seller_id)
                VALUES ('10000000-0000-4000-8000-000000000004',
                        '10000000-0000-4000-8000-000000000003', 'Store child', 2, 'ACTIVE', 'STORE',
                        '20000000-0000-4000-8000-000000000001')
                """,
                """
                INSERT INTO catalog_svc.store_category_global_mappings
                    (store_category_id, global_category_id, requested_by)
                VALUES ('10000000-0000-4000-8000-000000000004',
                        '10000000-0000-4000-8000-000000000002',
                        '20000000-0000-4000-8000-000000000001')
                """
        );

        assertThatThrownBy(() -> execute("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope, seller_id)
                VALUES ('10000000-0000-4000-8000-000000000005',
                        '10000000-0000-4000-8000-000000000003', 'Wrong seller child', 2, 'ACTIVE', 'STORE',
                        '20000000-0000-4000-8000-000000000002')
                """))
                .isInstanceOf(SQLException.class);
    }

    private void execute(String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())) {
            connection.createStatement().execute(sql);
        }
    }

    private void executeInTransaction(String... statements) throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())) {
            connection.setAutoCommit(false);
            try {
                for (String statement : statements) {
                    connection.createStatement().execute(statement);
                }
                connection.commit();
            } catch (SQLException exception) {
                connection.rollback();
                throw exception;
            }
        }
    }

    private long count(String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
             ResultSet resultSet = connection.createStatement().executeQuery(sql)) {
            resultSet.next();
            return resultSet.getLong(1);
        }
    }
}
