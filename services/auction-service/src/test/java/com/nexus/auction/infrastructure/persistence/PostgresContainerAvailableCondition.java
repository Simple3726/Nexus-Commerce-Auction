package com.nexus.auction.infrastructure.persistence;

import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;

public class PostgresContainerAvailableCondition implements ExecutionCondition {

    @Override
    public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
        if (AbstractPostgresIntegrationTest.isDatabaseAvailable()) {
            return ConditionEvaluationResult.enabled("PostgreSQL container is available");
        } else {
            return ConditionEvaluationResult.disabled(
                    "PostgreSQL container is not reachable. Skipping integration test."
            );
        }
    }
}

