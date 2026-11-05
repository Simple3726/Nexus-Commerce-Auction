package com.nexus.commerce.infrastructure.persistence;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

/**
 * Base class for commerce integration tests that need a real PostgreSQL database.
 * Supports dual-mode execution:
 * 1. CI mode: Connects to a dedicated external PostgreSQL service provided by GitLab CI (via COMMERCE_TEST_DB_URL).
 * 2. Local mode: Spins up a single shared PostgreSQL Testcontainers container when Docker daemon is available.
 *
 * If neither is available, fails fast with a clear configuration error instead of silently skipping or falling back
 * to an unreachable localhost database.
 */
abstract class AbstractPostgresIntegrationTest {

    private static final Logger log = LoggerFactory.getLogger(AbstractPostgresIntegrationTest.class);

    static final String DB_URL;
    static final String DB_USER;
    static final String DB_PASSWORD;
    static final PostgreSQLContainer<?> postgres;

    static {
        String ciDbUrl = resolveConfig("COMMERCE_TEST_DB_URL", "commerce.test.db.url", null);

        if (ciDbUrl != null && !ciDbUrl.isBlank()) {
            // CI mode: use external PostgreSQL service
            String url = ciDbUrl.trim();
            if (!url.contains("currentSchema=")) {
                url += (url.contains("?") ? "&" : "?") + "currentSchema=commerce_svc";
            }
            DB_URL = url;
            DB_USER = resolveConfig("COMMERCE_TEST_DB_USER", "commerce.test.db.user", "commerce_test");
            DB_PASSWORD = resolveConfig("COMMERCE_TEST_DB_PASSWORD", "commerce.test.db.password", "commerce_test_pw");
            postgres = null;

            log.info("CI mode: Using external PostgreSQL database from COMMERCE_TEST_DB_URL: {}", DB_URL);
            waitForDatabaseAndInitSchema(DB_URL, DB_USER, DB_PASSWORD);
        } else {
            // Local mode: use Testcontainers
            boolean dockerAvailable = false;
            try {
                dockerAvailable = DockerClientFactory.instance().isDockerAvailable();
            } catch (Throwable t) {
                dockerAvailable = false;
            }

            if (!dockerAvailable) {
                boolean isCi = "true".equalsIgnoreCase(System.getenv("CI")) || System.getenv("GITLAB_CI") != null;
                String errorMsg = isCi
                        ? "GitLab CI detected but neither COMMERCE_TEST_DB_URL nor Docker daemon is available. " +
                          "Please ensure the postgres service is configured in .gitlab-ci.yml."
                        : "Docker is not available and no external PostgreSQL database configured via COMMERCE_TEST_DB_URL. " +
                          "Cannot execute PostgreSQL integration tests.";
                log.error(errorMsg);
                throw new IllegalStateException(errorMsg);
            }

            log.info("Local mode: Starting shared PostgreSQL Testcontainers container for commerce integration tests...");
            postgres = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/commerce_schema.sql");
            postgres.start();

            DB_URL = postgres.getJdbcUrl() + "&currentSchema=commerce_svc";
            DB_USER = postgres.getUsername();
            DB_PASSWORD = postgres.getPassword();
        }
    }

    private static String resolveConfig(String envKey, String sysPropKey, String defaultValue) {
        String val = System.getenv(envKey);
        if (val == null || val.isBlank()) {
            val = System.getProperty(sysPropKey);
        }
        if (val == null || val.isBlank()) {
            return defaultValue;
        }
        return val.trim();
    }

    private static void waitForDatabaseAndInitSchema(String jdbcUrl, String user, String password) {
        long timeoutMs = 30_000;
        long startTime = System.currentTimeMillis();
        boolean connected = false;
        Throwable lastError = null;

        log.info("Connecting to external PostgreSQL at {}...", jdbcUrl);
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS commerce_svc;");
                connected = true;
                log.info("Successfully connected to external PostgreSQL and ensured schema commerce_svc exists.");
                break;
            } catch (Throwable t) {
                lastError = t;
                log.debug("Waiting for PostgreSQL service to be ready: {}", t.getMessage());
                try {
                    Thread.sleep(1000);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }

        if (!connected) {
            String errorMsg = "Failed to connect to external PostgreSQL database at " + jdbcUrl + " within " + (timeoutMs / 1000) + "s";
            log.error(errorMsg, lastError);
            throw new IllegalStateException(errorMsg, lastError);
        }
    }

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> DB_URL);
        registry.add("spring.datasource.username", () -> DB_USER);
        registry.add("spring.datasource.password", () -> DB_PASSWORD);
        registry.add("spring.flyway.url", () -> DB_URL);
        registry.add("spring.flyway.user", () -> DB_USER);
        registry.add("spring.flyway.password", () -> DB_PASSWORD);
        registry.add("spring.flyway.create-schemas", () -> true);
    }
}
