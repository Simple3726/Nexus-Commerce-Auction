package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class ProductCategoryMembershipMigrationIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @Test
    void v4BackfillsEveryLegacyProductCategoryRelationship() throws SQLException {
        migrateTo(MigrationVersion.fromVersion("2"));

        long legacyProductCount = count("SELECT COUNT(*) FROM catalog_svc.products");
        assertThat(legacyProductCount).isPositive();

        migrateTo(null);

        assertThat(count("SELECT COUNT(*) FROM catalog_svc.product_category_memberships"))
                .isEqualTo(legacyProductCount);
        assertThat(count("""
                SELECT COUNT(*)
                FROM catalog_svc.products p
                LEFT JOIN catalog_svc.product_category_memberships pcm
                  ON pcm.product_id = p.id AND pcm.category_id = p.category_id
                WHERE pcm.product_id IS NULL
                """))
                .isZero();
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

    private long count(String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
             ResultSet resultSet = connection.createStatement().executeQuery(sql)) {
            resultSet.next();
            return resultSet.getLong(1);
        }
    }
}
