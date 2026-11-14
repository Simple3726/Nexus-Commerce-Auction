package com.nexus.auction.infrastructure.persistence;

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
 * JUnit 5 ExecutionCondition to gracefully manage PostgreSQL integration tests across environments.
 *
 * Rules (approved by Leader Chiến):
 * 1. CI environment without Docker daemon: Gracefully SKIP the integration test before Spring Boot
 *    ApplicationContext or Flyway is initialized.
 * 2. Local environment with Docker daemon: ENABLE test using Testcontainers (Priority 1).
 * 3. Local environment without Docker: ENABLE test if local PostgreSQL is reachable (Priority 2).
 * 4. Local environment with neither: DISABLE test with a clear explanatory diagnostic message (Priority 3).
 *
 * Preservation of 22 baseline tests:
 * AuctionRealHttpIntegrationTest and AuctionPostgresConcurrencyIntegrationTest require local PostgreSQL
 * container (e.g. port 5432/5434) with running services. They are enabled only when local PostgreSQL is reachable.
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
        Class<?> testClass = context.getTestClass().orElse(null);

        // Baseline tests preservation: AuctionRealHttpIntegrationTest and AuctionPostgresConcurrencyIntegrationTest
        // specifically require the local nexus-postgres container environment.
        if (testClass != null && (
                testClass.getSimpleName().contains("AuctionRealHttpIntegrationTest")
                || testClass.getSimpleName().contains("AuctionPostgresConcurrencyIntegrationTest"))) {
            if (isLocalPostgresAvailable()) {
                return ConditionEvaluationResult.enabled(
                        "Local PostgreSQL container is available on port 5432 or 5434."
                );
            } else {
                String reason = "Local PostgreSQL container is not reachable. Skipping baseline integration test: "
                        + testClass.getSimpleName();
                log.info("{}", reason);
                return ConditionEvaluationResult.disabled(reason);
            }
        }

        boolean isCi = isCiEnvironment();
        boolean forceLocal = isForceLocalPostgres();

        if (forceLocal) {
            if (isLocalPostgresAvailable()) {
                return ConditionEvaluationResult.enabled(
                        "Force local PostgreSQL mode is active and local database is reachable."
                );
            } else {
                String reason = "Force local PostgreSQL mode is active but local database connection failed. " +
                        "Ensure local PostgreSQL is running on port 5432 or 5434 with auction_app credentials.";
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
                "Skipping PostgreSQL integration tests.";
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
                || "true".equalsIgnoreCase(System.getenv("AUCTION_USE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getProperty("force.local.postgres"))
                || "true".equalsIgnoreCase(System.getProperty("auction.use.local.postgres"));
    }

    public static boolean isDockerAvailable() {
        if ("false".equalsIgnoreCase(System.getProperty("docker.available"))
                || "false".equalsIgnoreCase(System.getenv("DOCKER_AVAILABLE"))) {
            return false;
        }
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
        }

        int[] portsToProbe = new int[]{5432, 5434};
        for (int port : portsToProbe) {
            if (canConnectTo(port)) {
                return port;
            }
        }
        return null;
    }

    private static boolean canConnectTo(int port) {
        String host = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
        String db = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
        String user = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "auction_app");
        String password = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_auction_pw");

        String url = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable";
        try (Connection conn = DriverManager.getConnection(url, user, password)) {
            return conn.isValid(2);
        } catch (Throwable ignored) {
            return false;
        }
    }
}
