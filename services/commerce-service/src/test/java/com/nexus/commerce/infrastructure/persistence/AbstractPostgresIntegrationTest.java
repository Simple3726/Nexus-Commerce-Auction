package com.nexus.commerce.infrastructure.persistence;

import org.junit.jupiter.api.condition.DisabledIf;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Base class for commerce integration tests that need a real PostgreSQL.
 * Starts a single shared Postgres container via Testcontainers; when Docker is not available
 * (e.g. the CI runner) the tests are skipped instead of failing.
 */
@DisabledIf(value = "isDockerUnavailable", disabledReason = "Docker is not available")
abstract class AbstractPostgresIntegrationTest {

    static final PostgreSQLContainer<?> postgres;
    static final boolean DOCKER_AVAILABLE;

    static {
        boolean available = false;
        try {
            available = DockerClientFactory.instance().isDockerAvailable();
        } catch (Throwable t) {
            available = false;
        }
        DOCKER_AVAILABLE = available;
        if (DOCKER_AVAILABLE) {
            postgres = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/commerce_schema.sql");
            postgres.start();
        } else {
            postgres = null;
        }
    }

    static boolean isDockerUnavailable() {
        return !DOCKER_AVAILABLE;
    }

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        if (postgres != null && postgres.isRunning()) {
            String url = postgres.getJdbcUrl() + "&currentSchema=commerce_svc";
            registry.add("spring.datasource.url", () -> url);
            registry.add("spring.datasource.username", postgres::getUsername);
            registry.add("spring.datasource.password", postgres::getPassword);
            // Flyway has its own url/user/password in application.yml
            registry.add("spring.flyway.url", () -> url);
            registry.add("spring.flyway.user", postgres::getUsername);
            registry.add("spring.flyway.password", postgres::getPassword);
        }
    }
}
