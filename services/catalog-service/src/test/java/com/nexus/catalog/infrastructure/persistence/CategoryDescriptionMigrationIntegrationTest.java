package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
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
class CategoryDescriptionMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    @Order(1)
    void v10MigratesSuccessfullyAfterV1ToV9AndPreservesExistingCategories() throws SQLException {
        // Run migration to V9 first
        migrateTo("9");

        // Verify V8 seed category exists
        UUID seedStore1 = UUID.fromString("38f6fc85-5060-4e71-bfec-7754443e1001");
        String nameV9 = queryString("SELECT name FROM catalog_svc.categories WHERE id = ?", seedStore1);
        assertThat(nameV9).isNotNull();

        // Now migrate to V10 (latest)
        migrateTo(null);

        // Verify description column exists and is NULL for legacy category
        String descLegacy = queryString("SELECT description FROM catalog_svc.categories WHERE id = ?", seedStore1);
        assertThat(descLegacy).isNull();

        // Verify that we can update description on existing category
        executeWork(connection -> {
            try (PreparedStatement ps = connection.prepareStatement(
                    "UPDATE catalog_svc.categories SET description = ? WHERE id = ?")) {
                ps.setString(1, "Updated legacy category description");
                ps.setObject(2, seedStore1);
                ps.executeUpdate();
            }
        });

        String descUpdated = queryString("SELECT description FROM catalog_svc.categories WHERE id = ?", seedStore1);
        assertThat(descUpdated).isEqualTo("Updated legacy category description");
    }

    private void migrateTo(String targetVersion) {
        var builder = Flyway.configure()
                .dataSource(postgres.getJdbcUrl() + "&currentSchema=catalog_svc", postgres.getUsername(), postgres.getPassword())
                .defaultSchema("catalog_svc")
                .schemas("catalog_svc")
                .locations("classpath:db/migration");
        if (targetVersion != null) {
            builder.target(MigrationVersion.fromVersion(targetVersion));
        }
        builder.load().migrate();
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

    private void executeWork(SqlWork work) throws SQLException {
        try (Connection connection = newConnection()) {
            work.execute(connection);
        }
    }

    private Connection newConnection() throws SQLException {
        return DriverManager.getConnection(postgres.getJdbcUrl() + "&currentSchema=catalog_svc", postgres.getUsername(), postgres.getPassword());
    }

    private void bind(PreparedStatement statement, Object... parameters) throws SQLException {
        for (int index = 0; index < parameters.length; index++) {
            statement.setObject(index + 1, parameters[index]);
        }
    }

    @FunctionalInterface
    private interface SqlWork {
        void execute(Connection connection) throws SQLException;
    }
}
