package com.nexus.notification.infrastructure.persistence;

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
 * Base class for notification-service integration tests requiring a real PostgreSQL database.
 * Priority 1: Isolated PostgreSQL 16 Testcontainers container.
 * Priority 2: Local PostgreSQL fallback using notification_app credentials and isolated test schema.
 * Priority 3: Graceful skip on CI when neither Docker nor local PostgreSQL is available.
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
    static String DB_SCHEMA;
    static PostgreSQLContainer<?> postgres;

    private static synchronized void ensureInitialized() {
        if (initialized) {
            return;
        }

        boolean forceLocal = PostgresContainerAvailableCondition.isForceLocalPostgres();
        boolean dockerAvailable = !forceLocal && PostgresContainerAvailableCondition.isDockerAvailable();

        if (dockerAvailable) {
            log.info("Starting isolated PostgreSQL Testcontainers container (postgres:16-alpine) for notification-service...");
            postgres = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/notification_schema.sql");
            postgres.start();

            DB_SCHEMA = "notification_svc";
            String jdbcUrl = postgres.getJdbcUrl();
            DB_URL = jdbcUrl.contains("?")
                    ? jdbcUrl + "&currentSchema=" + DB_SCHEMA
                    : jdbcUrl + "?currentSchema=" + DB_SCHEMA;
            DB_USER = postgres.getUsername();
            DB_PASSWORD = postgres.getPassword();

            initSchemaAndExtensions(postgres.getJdbcUrl(), DB_USER, DB_PASSWORD, DB_SCHEMA);
            log.info("Testcontainers PostgreSQL started successfully at {}", postgres.getJdbcUrl());
        } else if (PostgresContainerAvailableCondition.isLocalPostgresAvailable() || forceLocal) {
            String host = resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
            Integer workingPort = PostgresContainerAvailableCondition.resolveWorkingLocalPort();
            String port = workingPort != null
                    ? String.valueOf(workingPort)
                    : resolveConfig("LOCAL_POSTGRES_PORT", "local.postgres.port", "5434");
            String db = resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
            DB_USER = resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "notification_app");
            DB_PASSWORD = resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_notification_pw");
            DB_SCHEMA = resolveConfig("LOCAL_POSTGRES_SCHEMA", "local.postgres.schema", "notification_svc");

            DB_URL = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable&currentSchema=" + DB_SCHEMA;
            postgres = null;

            log.info("Connecting to local PostgreSQL database at {}:{} (database: {}, schema: {})...", host, port, db, DB_SCHEMA);
            initSchemaAndExtensions(DB_URL, DB_USER, DB_PASSWORD, DB_SCHEMA);
        } else {
            String msg = "Unable to initialize PostgreSQL for notification-service integration tests: Docker daemon is unavailable and local PostgreSQL is not reachable.";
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

    static void initSchemaAndExtensions(String jdbcUrl, String user, String password, String schema) {
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             Statement stmt = conn.createStatement()) {
            try {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS " + schema + ";");
            } catch (Throwable t) {
                stmt.execute("SELECT 1 FROM information_schema.schemata WHERE schema_name = '" + schema + "';");
            }
            try {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS extensions;");
            } catch (Throwable ignored) {
            }
            try {
                stmt.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;");
            } catch (Throwable ignored) {
            }
            try {
                stmt.execute("CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;");
            } catch (Throwable ignored) {
            }
            log.info("PostgreSQL connected successfully and verified schema '{}' is accessible.", schema);
        } catch (Throwable t) {
            String msg = "Failed to verify or initialize PostgreSQL test schema at " + jdbcUrl;
            log.error("{}: {}", msg, t.getMessage());
            throw new IllegalStateException(msg, t);
        }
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
