package com.nexus.commerce.infrastructure.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Enables Spring {@code @Scheduled} workers (outbox relay, payment expiry, refund)
 * by default in production/dev, while honoring {@code spring.task.scheduling.enabled=false} in tests.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(
        name = "spring.task.scheduling.enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class SchedulingConfig {
}
