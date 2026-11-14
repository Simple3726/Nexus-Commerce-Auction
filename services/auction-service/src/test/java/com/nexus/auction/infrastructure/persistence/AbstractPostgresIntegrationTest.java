package com.nexus.auction.infrastructure.persistence;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.TimeZone;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Base class for auction integration tests that need a real PostgreSQL database.
 * Strategy (approved by Leader Chiến):
 * 1. Priority 1 (Local/CI with Docker): Spin up an isolated PostgreSQL Testcontainers container (postgres:16-alpine).
 * 2. Priority 2 (Local without Docker): Fallback to local PostgreSQL (127.0.0.1:5432 or 5434) using dedicated schema.
 * 3. Priority 3 (CI without Docker): Gracefully skip test before Spring Boot or Flyway initializes.
 */
@ExtendWith(PostgresContainerAvailableCondition.class)
public abstract class AbstractPostgresIntegrationTest {

    private static final Logger log = LoggerFactory.getLogger(AbstractPostgresIntegrationTest.class);

    static {
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    private static volatile boolean initialized = false;

    static String DB_URL;
    static String DB_USER;
    static String DB_PASSWORD;
    static String DB_SCHEMA = "auction_svc";
    static PostgreSQLContainer<?> postgres;

    public static synchronized void ensureInitialized() {
        if (initialized) {
            return;
        }

        boolean forceLocal = PostgresContainerAvailableCondition.isForceLocalPostgres();
        boolean dockerAvailable = !forceLocal && PostgresContainerAvailableCondition.isDockerAvailable();

        if (dockerAvailable) {
            // Priority 1: Testcontainers
            log.info("Starting isolated PostgreSQL Testcontainers container (postgres:16-alpine) for auction-service...");
            postgres = new PostgreSQLContainer<>("postgres:16-alpine");
            postgres.start();

            DB_SCHEMA = "auction_svc";
            String jdbcUrl = postgres.getJdbcUrl();
            DB_URL = jdbcUrl.contains("?")
                    ? jdbcUrl + "&currentSchema=" + DB_SCHEMA + "&stringtype=unspecified"
                    : jdbcUrl + "?currentSchema=" + DB_SCHEMA + "&stringtype=unspecified";
            DB_USER = postgres.getUsername();
            DB_PASSWORD = postgres.getPassword();

            initSchema(postgres.getJdbcUrl(), DB_USER, DB_PASSWORD, DB_SCHEMA);
            log.info("Testcontainers PostgreSQL started successfully at {}", postgres.getJdbcUrl());
        } else if (PostgresContainerAvailableCondition.isLocalPostgresAvailable() || forceLocal) {
            // Priority 2: Local fallback PostgreSQL
            String host = resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
            Integer workingPort = PostgresContainerAvailableCondition.resolveWorkingLocalPort();
            String port = workingPort != null ? String.valueOf(workingPort) : resolveConfig("LOCAL_POSTGRES_PORT", "local.postgres.port", "5432");
            String db = resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
            DB_USER = resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "auction_app");
            DB_PASSWORD = resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_auction_pw");
            DB_SCHEMA = resolveConfig("LOCAL_POSTGRES_SCHEMA", "local.postgres.schema", "auction_svc");

            DB_URL = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable&currentSchema=" + DB_SCHEMA + "&stringtype=unspecified";
            postgres = null;

            log.info("Connecting to local PostgreSQL database at {}:{} (schema: {})...", host, port, DB_SCHEMA);
            initSchema(DB_URL, DB_USER, DB_PASSWORD, DB_SCHEMA);
        } else {
            String msg = "Unable to initialize PostgreSQL for integration tests: Docker daemon is unavailable and local PostgreSQL is not reachable.";
            log.error(msg);
            throw new IllegalStateException(msg);
        }

        initialized = true;
    }

    public static String resolveConfig(String envKey, String sysPropKey, String defaultValue) {
        String val = System.getenv(envKey);
        if (val == null || val.isBlank()) {
            val = System.getProperty(sysPropKey);
        }
        if (val == null || val.isBlank()) {
            return defaultValue;
        }
        return val.trim();
    }

    public static void initSchema(String jdbcUrl, String user, String password, String schema) {
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             Statement stmt = conn.createStatement()) {
            stmt.execute("CREATE SCHEMA IF NOT EXISTS " + schema + ";");
            log.info("PostgreSQL connected successfully and verified schema '{}' is accessible.", schema);
        } catch (Throwable t) {
            String msg = "Failed to verify or initialize PostgreSQL test schema at " + jdbcUrl;
            log.error(msg + ": " + t.getMessage());
            throw new IllegalStateException(msg, t);
        }
    }

    public static boolean isDatabaseAvailable() {
        return PostgresContainerAvailableCondition.isDockerAvailable() || PostgresContainerAvailableCondition.isLocalPostgresAvailable();
    }

    public static PostgreSQLContainer<?> getPostgres() {
        ensureInitialized();
        return postgres;
    }

    public static String getDbUrl() {
        ensureInitialized();
        return DB_URL;
    }

    public static String getDbUser() {
        ensureInitialized();
        return DB_USER;
    }

    public static String getDbPassword() {
        ensureInitialized();
        return DB_PASSWORD;
    }

    public static String getDbSchema() {
        return DB_SCHEMA;
    }

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        ensureInitialized();
        registry.add("spring.datasource.url", () -> DB_URL);
        registry.add("spring.datasource.username", () -> DB_USER);
        registry.add("spring.datasource.password", () -> DB_PASSWORD);
        registry.add("spring.flyway.url", () -> DB_URL);
        registry.add("spring.flyway.user", () -> DB_USER);
        registry.add("spring.flyway.password", () -> DB_PASSWORD);
        registry.add("spring.flyway.schemas", () -> DB_SCHEMA);
        registry.add("spring.flyway.default-schema", () -> DB_SCHEMA);
        registry.add("spring.flyway.create-schemas", () -> true);
        registry.add("spring.flyway.enabled", () -> true);
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> DB_SCHEMA);
    }
}
