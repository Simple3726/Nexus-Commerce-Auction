package com.nexus.user.infrastructure.address;

import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.domain.port.address.SpatialBoundaryChecker;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Fail-fast startup readiness validator for {@link AddressVerificationMode#ENFORCE}.
 * Ensures the application refuses to boot in ENFORCE mode unless HMAC secrets, token enforcement,
 * authoritative DB catalog, provider configuration, PostGIS spatial boundary coverage, and durable
 * replay protection are all active. {@link AddressVerificationMode#SHADOW} remains non-blocking for
 * local development and offline tests.
 */
@Slf4j
@Component
public class AddressVerificationStartupValidator implements SmartInitializingSingleton {

    private static final List<String> DISALLOWED_SECRET_PREFIXES = List.of(
            "test-", "changeme", "dev-", "dummy", "sample", "example", "default", "secret"
    );

    private final AddressVerificationProperties properties;
    private final AddressVerificationTokenService tokenService;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final AddressSuggestionProvider suggestionProvider;
    private final SpatialBoundaryChecker spatialBoundaryChecker;
    private final AddressTokenReplayGuard replayGuard;
    private final Environment environment;
    private final boolean allowClasspathFallback;

    @Autowired
    public AddressVerificationStartupValidator(
            AddressVerificationProperties properties,
            AddressVerificationTokenService tokenService,
            AdministrativeDivisionCatalog divisionCatalog,
            AddressSuggestionProvider suggestionProvider,
            SpatialBoundaryChecker spatialBoundaryChecker,
            AddressTokenReplayGuard replayGuard,
            Environment environment,
            @Value("${nexus.address.catalog.allow-classpath-fallback:true}") boolean allowClasspathFallback
    ) {
        this.properties = properties;
        this.tokenService = tokenService;
        this.divisionCatalog = divisionCatalog;
        this.suggestionProvider = suggestionProvider;
        this.spatialBoundaryChecker = spatialBoundaryChecker;
        this.replayGuard = replayGuard;
        this.environment = environment;
        this.allowClasspathFallback = allowClasspathFallback;
    }

    @Override
    public void afterSingletonsInstantiated() {
        validateStartupReadiness();
    }

    public void validateStartupReadiness() {
        AddressVerificationMode mode = properties.getMode() != null
                ? properties.getMode()
                : AddressVerificationMode.SHADOW;
        if (mode != AddressVerificationMode.ENFORCE) {
            log.info("Address verification startup check: mode={} (non-ENFORCE startup permitted)", mode);
            return;
        }

        List<String> failures = new ArrayList<>();

        if (tokenService == null || !tokenService.isSigningConfigured()) {
            failures.add("Valid >=256-bit HMAC secret (NEXUS_ADDRESS_VERIFICATION_HMAC_SECRET) and positive TTL required");
        } else if (!isExplicitTestProfile() && looksLikePlaceholderSecret(properties.getHmacSecret())) {
            failures.add("Test/placeholder HMAC verification secret is disallowed outside test profile");
        }

        if (!properties.isRequireVerificationToken()) {
            failures.add("nexus.address.verification.require-verification-token must be true in ENFORCE mode");
        }
        if (!properties.isFailClosedReplayOnRedisError()) {
            failures.add("nexus.address.verification.fail-closed-replay-on-redis-error must be true in ENFORCE mode");
        }
        if (allowClasspathFallback) {
            failures.add("nexus.address.catalog.allow-classpath-fallback must be false in ENFORCE mode");
        }
        if (divisionCatalog == null || !divisionCatalog.isAuthoritative()) {
            failures.add("Authoritative PostgreSQL administrative catalog is unavailable");
        }
        if (suggestionProvider == null || !suggestionProvider.isAvailable() || !suggestionProvider.isAuthoritative()) {
            failures.add("Authoritative geocoding provider is not configured or unavailable");
        }
        if (properties.isRequirePolygonBoundary()
                && (spatialBoundaryChecker == null || !spatialBoundaryChecker.isAvailable())) {
            failures.add("Authoritative spatial boundary checker (PostGIS) is unavailable while require-polygon-boundary is enabled");
        }
        if (replayGuard == null || !replayGuard.isDurableLedgerReady()) {
            failures.add("Durable PostgreSQL transactional replay ledger (user_svc.consumed_address_tokens) is missing or unavailable");
        }

        if (!failures.isEmpty()) {
            throw new IllegalStateException(
                    "Address verification ENFORCE mode startup blocked: " + String.join("; ", failures)
            );
        }
    }

    private boolean isExplicitTestProfile() {
        if (environment == null || environment.getActiveProfiles() == null) {
            return false;
        }
        return Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "test".equalsIgnoreCase(p));
    }

    private static boolean looksLikePlaceholderSecret(String secret) {
        if (secret == null) {
            return true;
        }
        String norm = secret.strip().toLowerCase(Locale.ROOT);
        for (String prefix : DISALLOWED_SECRET_PREFIXES) {
            if (norm.startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }
}
