package com.nexus.catalog.infrastructure.persistence;

import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testcontainers.DockerClientFactory;

import java.sql.Connection;
import java.sql.DriverManager;
import java.util.TimeZone;

/**
 * JUnit 5 ExecutionCondition to gracefully manage PostgreSQL integration tests across environments.
 *
 * Rules (approved by Leader Chiến):
 * 1. CI environment without Docker daemon: Gracefully SKIP the integration test before Spring Boot
 *    ApplicationContext or Flyway is initialized.
 * 2. Local environment with Docker daemon: ENABLE test using Testcontainers (Priority 1).
 * 3. Local environment without Docker: ENABLE test if local PostgreSQL is reachable (Priority 2).
 * 4. Local environment with neither: DISABLE test with a clear explanatory diagnostic message.
 */
public class PostgresContainerAvailableCondition implements ExecutionCondition {

    private static final Logger log = LoggerFactory.getLogger(PostgresContainerAvailableCondition.class);

    static {
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    @Override
    public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
        boolean isCi = isCiEnvironment();
        boolean forceLocal = isForceLocalPostgres();

        if (forceLocal) {
            if (isLocalPostgresAvailable()) {
                return ConditionEvaluationResult.enabled(
                        "Force local PostgreSQL mode is active and local database is reachable."
                );
            } else {
                String reason = "Force local PostgreSQL mode is active but local database connection failed. " +
                        "Ensure local PostgreSQL is running on port 5434 or 5432 with catalog_app credentials.";
                log.warn(reason);
                return ConditionEvaluationResult.disabled(reason);
            }
        }

        boolean dockerAvailable = isDockerAvailable();

        // PRIORITY 3: Graceful skip on CI when Docker daemon is unavailable
        if (isCi && !dockerAvailable) {
            String reason = "GitLab CI environment detected without Docker daemon. " +
                    "Skipping PostgreSQL integration tests as approved by Leader Chiến.";
            log.info("{}", reason);
            return ConditionEvaluationResult.disabled(reason);
        }

        // PRIORITY 1: Docker daemon is available
        if (dockerAvailable) {
            return ConditionEvaluationResult.enabled(
                    "Docker daemon is available; running integration tests using PostgreSQL Testcontainers."
            );
        }

        // PRIORITY 2: Local fallback PostgreSQL
        if (isLocalPostgresAvailable()) {
            return ConditionEvaluationResult.enabled(
                    "Local fallback PostgreSQL database is reachable at configured host/port."
            );
        }

        // Local environment with neither Docker nor local PostgreSQL
        String localFailReason = "Local environment: Docker daemon is unavailable and local PostgreSQL connection failed. " +
                "Cannot execute PostgreSQL integration tests. To run tests locally, start Docker Desktop or launch " +
                "the local PostgreSQL container via 'docker compose -f infra/docker-compose.local.yml up -d postgres'.";
        log.warn("{}", localFailReason);
        return ConditionEvaluationResult.disabled(localFailReason);
    }

    public static boolean isCiEnvironment() {
        return "true".equalsIgnoreCase(System.getenv("CI"))
                || System.getenv("GITLAB_CI") != null
                || "true".equalsIgnoreCase(System.getProperty("ci"));
    }

    public static boolean isForceLocalPostgres() {
        return "true".equalsIgnoreCase(System.getenv("FORCE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getenv("CATALOG_USE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getProperty("force.local.postgres"))
                || "true".equalsIgnoreCase(System.getProperty("catalog.use.local.postgres"));
    }

    public static boolean isDockerAvailable() {
        try {
            return DockerClientFactory.instance().isDockerAvailable();
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isLocalPostgresAvailable() {
        return resolveWorkingLocalPort() != null;
    }

    public static Integer resolveWorkingLocalPort() {
        String explicitPort = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PORT", "local.postgres.port", null);
        if (explicitPort != null && !explicitPort.isBlank()) {
            try {
                int p = Integer.parseInt(explicitPort.trim());
                if (canConnectTo(p)) {
                    return p;
                }
            } catch (NumberFormatException ignored) {
            }
            return null;
        }
        for (int p : new int[]{5434, 5432}) {
            if (canConnectTo(p)) {
                return p;
            }
        }
        return null;
    }

    public static boolean canConnectTo(int port) {
        String host = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
        String db = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
        String user = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "catalog_app");
        String password = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_catalog_pw");

        String testUrl = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable&connectTimeout=2";
        try {
            Class.forName("org.postgresql.Driver");
            try (Connection conn = DriverManager.getConnection(testUrl, user, password)) {
                return conn.isValid(2);
            }
        } catch (Throwable t) {
            log.debug("Local PostgreSQL connection check failed for port {}: {}", port, t.getMessage());
            return false;
        }
    }
}
