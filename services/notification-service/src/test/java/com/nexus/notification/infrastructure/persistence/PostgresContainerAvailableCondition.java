package com.nexus.notification.infrastructure.persistence;

import java.sql.Connection;
import java.sql.DriverManager;
import java.util.TimeZone;
import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testcontainers.DockerClientFactory;

/**
 * JUnit 5 ExecutionCondition to gracefully skip PostgreSQL integration tests before Spring Boot
 * or Flyway initializes when running on CI without Docker or a local PostgreSQL instance.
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
                        "Force local PostgreSQL mode is active and local database is reachable.");
            }
            String reason = "Force local PostgreSQL mode is active but local database connection failed. "
                    + "Ensure local PostgreSQL is reachable with notification_app credentials.";
            log.warn(reason);
            return ConditionEvaluationResult.disabled(reason);
        }

        boolean dockerAvailable = isDockerAvailable();

        if (isCi && !dockerAvailable) {
            String reason = "CI environment detected without Docker daemon. Skipping notification-service PostgreSQL integration tests.";
            log.info("{}", reason);
            return ConditionEvaluationResult.disabled(reason);
        }

        if (dockerAvailable) {
            return ConditionEvaluationResult.enabled(
                    "Docker daemon is available; running notification-service integration tests using PostgreSQL Testcontainers.");
        }

        if (isLocalPostgresAvailable()) {
            return ConditionEvaluationResult.enabled(
                    "Local fallback PostgreSQL database is reachable at configured host/port.");
        }

        String localFailReason = "Local environment: Docker daemon is unavailable and local PostgreSQL connection failed. "
                + "Cannot execute notification-service PostgreSQL integration tests.";
        log.warn("{}", localFailReason);
        return ConditionEvaluationResult.disabled(localFailReason);
    }

    public static boolean isCiEnvironment() {
        return "true".equalsIgnoreCase(System.getenv("CI"))
                || "true".equalsIgnoreCase(System.getenv("GITHUB_ACTIONS"))
                || "true".equalsIgnoreCase(System.getProperty("ci"));
    }

    public static boolean isForceLocalPostgres() {
        return "true".equalsIgnoreCase(System.getenv("FORCE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getenv("NOTIFICATION_USE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getProperty("force.local.postgres"))
                || "true".equalsIgnoreCase(System.getProperty("notification.use.local.postgres"));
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
        String user = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "notification_app");
        String password = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_notification_pw");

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
