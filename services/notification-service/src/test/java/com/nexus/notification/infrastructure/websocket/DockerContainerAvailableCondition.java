package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.infrastructure.persistence.PostgresContainerAvailableCondition;
import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtensionContext;

/**
 * JUnit 5 ExecutionCondition for isolated Docker-backed Redis and STOMP integration tests.
 * Gracefully skips on CI environments where Docker daemon is unavailable so local Redis
 * instances are never mutated or depended upon.
 */
public class DockerContainerAvailableCondition implements ExecutionCondition {

    @Override
    public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
        if (PostgresContainerAvailableCondition.isDockerAvailable()) {
            return ConditionEvaluationResult.enabled("Docker daemon is available for isolated Testcontainers.");
        }
        return ConditionEvaluationResult.disabled("Docker daemon is not available; skipping container-backed WebSocket integration tests.");
    }
}
