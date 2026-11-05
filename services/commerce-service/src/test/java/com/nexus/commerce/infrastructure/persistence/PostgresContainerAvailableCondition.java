package com.nexus.commerce.infrastructure.persistence;

import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;

/**
 * JUnit 5 ExecutionCondition that skips PostgreSQL integration tests when no Docker container
 * or reachable PostgreSQL database is available (e.g. on standard CI runners without Docker daemon).
 */
public class PostgresContainerAvailableCondition implements ExecutionCondition {

    @Override
    public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
        if (AbstractPostgresIntegrationTest.isDatabaseOrDockerAvailable()) {
            return ConditionEvaluationResult.enabled("PostgreSQL Docker container is available");
        } else {
            return ConditionEvaluationResult.disabled(
                    "PostgreSQL Docker container is not available. Skipping integration test."
            );
        }
    }
}
