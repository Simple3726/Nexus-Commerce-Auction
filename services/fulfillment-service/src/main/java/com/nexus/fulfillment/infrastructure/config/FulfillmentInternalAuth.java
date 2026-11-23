package com.nexus.fulfillment.infrastructure.config;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import org.springframework.core.env.Environment;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Shared constant-time X-Internal-Token verification and prod/staging configuration guard
 * for fulfillment-service internal endpoints.
 */
public final class FulfillmentInternalAuth {

    public static final String DEFAULT_LOCAL_TOKEN = "nexus-internal-secret-token";

    private FulfillmentInternalAuth() {
    }

    public static void validateProdConfiguration(Environment environment, String configuredToken) {
        if (environment == null) {
            return;
        }
        boolean restricted = Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "prod".equalsIgnoreCase(p)
                        || "production".equalsIgnoreCase(p)
                        || "staging".equalsIgnoreCase(p));
        if (restricted && (configuredToken == null
                || configuredToken.isBlank()
                || DEFAULT_LOCAL_TOKEN.equals(configuredToken.trim()))) {
            throw new IllegalStateException(
                    "Production/Staging requires non-default nexus.internal.token for fulfillment internal APIs"
            );
        }
    }

    public static void requireValidToken(String providedToken, String expectedToken) {
        if (providedToken == null || providedToken.isBlank()
                || expectedToken == null || expectedToken.isBlank()
                || !MessageDigest.isEqual(
                        providedToken.getBytes(StandardCharsets.UTF_8),
                        expectedToken.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }
    }
}
