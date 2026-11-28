package com.nexus.commerce.infrastructure.persistence;

import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

/**
 * Base class for commerce integration tests that need a real PostgreSQL database.
 * Supports:
 * 1. Testcontainers: spins up a shared PostgreSQL container when Docker daemon is available.
 * 2. Local Docker container: connects to running PostgreSQL container (e.g. nexus-postgres on localhost:5432).
 * 3. Graceful skip: when no PostgreSQL Docker container is reachable (e.g. standard CI runner without Docker daemon),
 *    the integration test is gracefully skipped instead of breaking the build.
 */
import java.util.TimeZone;

@ExtendWith(PostgresContainerAvailableCondition.class)
abstract class AbstractPostgresIntegrationTest {

    static {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    private static final Logger log = LoggerFactory.getLogger(AbstractPostgresIntegrationTest.class);

    static final String DB_URL;
    static final String DB_USER;
    static final String DB_PASSWORD;
    static final PostgreSQLContainer<?> postgres;
    static final boolean DOCKER_AVAILABLE;

    static {
        PostgreSQLContainer<?> container = null;
        String url = null;
        String user = null;
        String password = null;
        boolean available = false;

        // 1. Try Testcontainers first if Docker daemon is responsive
        try {
            if (DockerClientFactory.instance().isDockerAvailable()) {
                container = new PostgreSQLContainer<>("postgres:16-alpine")
                        .withInitScript("db/init/commerce_schema.sql");
                container.start();
                url = container.getJdbcUrl() + "&currentSchema=commerce_svc";
                user = container.getUsername();
                password = container.getPassword();
                available = true;
                log.info("Started PostgreSQL Testcontainers container: {}", url);
            }
        } catch (Throwable t) {
            log.debug("Testcontainers Docker daemon not directly available: {}", t.getMessage());
            container = null;
        }

        // 2. If Testcontainers is not available, check if local Docker PostgreSQL container is running on localhost:5432
        if (!available && isLocalPortOpen("127.0.0.1", 5432, 1000)) {
            String testUrl = "jdbc:postgresql://127.0.0.1:5432/postgres?sslmode=disable&currentSchema=commerce_svc";
            String testUser = "commerce_app";
            String testPass = "local_commerce_pw";
            try (Connection conn = DriverManager.getConnection(testUrl, testUser, testPass);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS commerce_svc;");
                url = testUrl;
                user = testUser;
                password = testPass;
                available = true;
                log.info("Connected to local running PostgreSQL Docker container: {}", url);
            } catch (Throwable t) {
                log.debug("Local PostgreSQL port is open but connection test failed: {}", t.getMessage());
            }
        }

        postgres = container;
        DB_URL = url;
        DB_USER = user;
        DB_PASSWORD = password;
        DOCKER_AVAILABLE = available;

        if (!DOCKER_AVAILABLE) {
            log.warn("PostgreSQL Docker container is not available. PostgreSQL integration tests will be skipped.");
        }
    }

    private static boolean isLocalPortOpen(String host, int port, int timeoutMs) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isDatabaseOrDockerAvailable() {
        return DOCKER_AVAILABLE;
    }

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        if (DOCKER_AVAILABLE && DB_URL != null) {
            registry.add("spring.datasource.url", () -> DB_URL);
            registry.add("spring.datasource.username", () -> DB_USER);
            registry.add("spring.datasource.password", () -> DB_PASSWORD);
            registry.add("spring.flyway.url", () -> DB_URL);
            registry.add("spring.flyway.user", () -> DB_USER);
            registry.add("spring.flyway.password", () -> DB_PASSWORD);
            registry.add("spring.flyway.create-schemas", () -> true);
            // Isolate Testcontainers concurrency tests from low Supabase DB_MAX_POOL_SIZE in local .env
            registry.add("spring.datasource.hikari.maximum-pool-size", () -> "8");
            registry.add("spring.datasource.hikari.minimum-idle", () -> "1");
            registry.add("spring.datasource.hikari.connection-timeout", () -> "30000");
        }
    }
}
