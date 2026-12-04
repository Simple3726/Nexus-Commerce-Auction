package com.nexus.user.infrastructure.persistence;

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
                        "Ensure local PostgreSQL is running on port 5432 with user_app credentials.";
                log.warn(reason);
                return ConditionEvaluationResult.disabled(reason);
            }
        }

        boolean dockerAvailable = isDockerAvailable();

        // PRIORITY 3: Graceful skip on CI when Docker daemon is unavailable
        if (isCi && !dockerAvailable) {
            String reason = "CI environment detected without Docker daemon. Skipping PostgreSQL integration tests.";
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

        String localFailReason = "Local environment: Docker daemon is unavailable and local PostgreSQL connection failed.";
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
                || "true".equalsIgnoreCase(System.getenv("USER_USE_LOCAL_POSTGRES"))
                || "true".equalsIgnoreCase(System.getProperty("force.local.postgres"));
    }

    public static boolean isDockerAvailable() {
        try {
            return DockerClientFactory.instance().isDockerAvailable();
        } catch (Throwable t) {
            log.debug("Docker availability check threw an exception: {}", t.getMessage());
            return false;
        }
    }

    public static boolean isLocalPostgresAvailable() {
        return resolveWorkingLocalPort() != null;
    }

    public static Integer resolveWorkingLocalPort() {
        int[] portsToProbe = new int[]{5432, 5434};
        for (int port : portsToProbe) {
            String url = "jdbc:postgresql://127.0.0.1:" + port + "/postgres?sslmode=disable";
            try (Connection conn = DriverManager.getConnection(url, "user_app", "local_user_pw")) {
                if (conn.isValid(2)) {
                    return port;
                }
            } catch (Throwable ignored) {
            }
        }
        return null;
    }
}
