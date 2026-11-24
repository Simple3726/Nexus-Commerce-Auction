package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.slf4j.Logger;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;

import java.util.function.Supplier;

/**
 * Shared bounded-retry HTTP executor and status classifier for external address providers.
 * Prevents duplicate retry loops and ensures provider credentials, raw bodies, and URL query
 * parameters are never exposed in logs or client exception messages.
 */
final class AddressProviderHttpExecutor {

    private static final int MAX_ALLOWED_RETRIES = 2;

    private AddressProviderHttpExecutor() {
    }

    static ResponseEntity<String> execute(
            Logger log,
            String providerLabel,
            String operation,
            int configuredMaxRetries,
            boolean returnNullOnNotFound,
            boolean treat423AsQuotaUnavailable,
            Supplier<ResponseEntity<String>> call
    ) {
        int maxRetries = Math.min(Math.max(configuredMaxRetries, 0), MAX_ALLOWED_RETRIES);
        int maxAttempts = 1 + maxRetries;

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return call.get();
            } catch (HttpStatusCodeException ex) {
                HttpStatusCode status = ex.getStatusCode();
                int code = status.value();

                if (code == HttpStatus.NOT_FOUND.value()) {
                    if (returnNullOnNotFound) {
                        return null;
                    }
                    log.error("{} {} returned HTTP 404 endpoint/resource error", providerLabel, operation);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                            "Address verification provider endpoint or resource is unavailable"
                    );
                }
                if (code == HttpStatus.UNAUTHORIZED.value() || code == HttpStatus.FORBIDDEN.value()) {
                    log.error("{} {} failed authentication/authorization (HTTP {})", providerLabel, operation, code);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                            "Address verification provider authentication/configuration failed"
                    );
                }
                if (treat423AsQuotaUnavailable && code == HttpStatus.LOCKED.value()) {
                    log.warn("{} {} rejected due to provider quota/permission limit (HTTP 423)", providerLabel, operation);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                            "Address verification provider quota exhausted or API disabled"
                    );
                }
                if (code == HttpStatus.TOO_MANY_REQUESTS.value()) {
                    log.warn("{} {} rejected due to provider rate limit (HTTP 429)", providerLabel, operation);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_RATE_LIMITED,
                            "Address verification provider rate limit or quota exceeded"
                    );
                }
                if (code == HttpStatus.BAD_REQUEST.value()) {
                    log.warn("{} {} rejected request parameters (HTTP 400)", providerLabel, operation);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                            "Address verification provider rejected request parameters"
                    );
                }
                if (status.is5xxServerError()) {
                    if (attempt < maxAttempts) {
                        log.warn("{} {} transient server error (HTTP {}), retrying attempt {}/{}",
                                providerLabel, operation, code, attempt + 1, maxAttempts);
                        continue;
                    }
                    log.error("{} {} failed after {} attempts (HTTP {})", providerLabel, operation, attempt, code);
                    throw new BusinessException(
                            UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                            "Address verification provider returned server error"
                    );
                }

                log.warn("{} {} failed with HTTP {}", providerLabel, operation, code);
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Address verification provider request failed"
                );
            } catch (ResourceAccessException ex) {
                if (attempt < maxAttempts) {
                    log.warn("{} {} timed out/network failure ({}), retrying attempt {}/{}",
                            providerLabel, operation, ex.getClass().getSimpleName(), attempt + 1, maxAttempts);
                    continue;
                }
                log.error("{} {} unreachable/timeout after {} attempts: {}",
                        providerLabel, operation, attempt, ex.getClass().getSimpleName());
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Address verification provider timed out or is unreachable"
                );
            }
        }

        throw new BusinessException(
                UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                "Address verification provider is currently unavailable"
        );
    }
}
