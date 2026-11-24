package com.nexus.user.address;

import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.domain.port.address.SpatialBoundaryChecker;
import com.nexus.user.infrastructure.address.AddressTokenReplayGuard;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationStartupValidator;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AddressVerificationStartupValidatorTest {

    private static final String PROD_LIKE_SECRET = "prod-9f8e7d6c5b4a392817263544536271809abcdef01234";

    private static AddressVerificationProperties readyEnforceProps() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        props.setHmacSecret(PROD_LIKE_SECRET);
        props.setRequireVerificationToken(true);
        props.setFailClosedReplayOnRedisError(true);
        props.setRequirePolygonBoundary(false);
        props.setSpatialProvider("UNAVAILABLE");
        props.setEvidenceTtlSeconds(1800L);
        return props;
    }

    @Test
    @DisplayName("SHADOW mode boots cleanly for local dev and offline tests without strict ENFORCE dependencies")
    void shadowMode_allowsStartupWithoutEnforceInfra() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.SHADOW);
        Environment env = mock(Environment.class);
        when(env.getActiveProfiles()).thenReturn(new String[]{"dev"});

        AddressVerificationStartupValidator validator = new AddressVerificationStartupValidator(
                props,
                new AddressVerificationTokenService(props),
                mock(AdministrativeDivisionCatalog.class),
                mock(AddressSuggestionProvider.class),
                mock(SpatialBoundaryChecker.class),
                mock(AddressTokenReplayGuard.class),
                env,
                true
        );

        assertDoesNotThrow(validator::validateStartupReadiness);
    }

    @Test
    @DisplayName("ENFORCE mode boots ONLY when every production security and spatial invariant holds")
    void enforceMode_succeedsWhenAllInvariantsHold() {
        AddressVerificationProperties props = readyEnforceProps();
        Environment env = mock(Environment.class);
        when(env.getActiveProfiles()).thenReturn(new String[]{"prod"});

        AdministrativeDivisionCatalog catalog = mock(AdministrativeDivisionCatalog.class);
        when(catalog.isAuthoritative()).thenReturn(true);
        AddressSuggestionProvider provider = mock(AddressSuggestionProvider.class);
        when(provider.isAvailable()).thenReturn(true);
        when(provider.isAuthoritative()).thenReturn(true);
        SpatialBoundaryChecker spatial = mock(SpatialBoundaryChecker.class);
        when(spatial.isAvailable()).thenReturn(true);
        AddressTokenReplayGuard replayGuard = mock(AddressTokenReplayGuard.class);
        when(replayGuard.isDurableLedgerReady()).thenReturn(true);

        AddressVerificationStartupValidator validator = new AddressVerificationStartupValidator(
                props, new AddressVerificationTokenService(props), catalog, provider, spatial, replayGuard, env, false
        );

        assertDoesNotThrow(validator::validateStartupReadiness);

        // Google Hybrid mode: UnavailableSpatialBoundaryChecker passes in ENFORCE when require-polygon-boundary=false
        SpatialBoundaryChecker unavailable = mock(SpatialBoundaryChecker.class);
        when(unavailable.isAvailable()).thenReturn(false);
        AddressVerificationStartupValidator hybridValidator = new AddressVerificationStartupValidator(
                props, new AddressVerificationTokenService(props), catalog, provider, unavailable, replayGuard, env, false
        );
        assertDoesNotThrow(hybridValidator::validateStartupReadiness);
    }

    @Test
    @DisplayName("Misconfigured ENFORCE mode fails fast on weak secret, placeholder secret, disabled token/boundary/replay flags, or fallback catalog")
    void enforceMode_failsFastOnMissingInvariants() {
        Environment prodEnv = mock(Environment.class);
        when(prodEnv.getActiveProfiles()).thenReturn(new String[]{"prod"});

        AdministrativeDivisionCatalog healthyCatalog = mock(AdministrativeDivisionCatalog.class);
        when(healthyCatalog.isAuthoritative()).thenReturn(true);
        AddressSuggestionProvider healthyProvider = mock(AddressSuggestionProvider.class);
        when(healthyProvider.isAvailable()).thenReturn(true);
        when(healthyProvider.isAuthoritative()).thenReturn(true);
        SpatialBoundaryChecker healthySpatial = mock(SpatialBoundaryChecker.class);
        when(healthySpatial.isAvailable()).thenReturn(true);
        AddressTokenReplayGuard healthyReplay = mock(AddressTokenReplayGuard.class);
        when(healthyReplay.isDurableLedgerReady()).thenReturn(true);

        // 1. Test-prefixed secret disallowed in prod profile
        AddressVerificationProperties testSecretProps = readyEnforceProps();
        testSecretProps.setHmacSecret("test-only-address-secret-012345678901234567890123");
        IllegalStateException exTestSecret = assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        testSecretProps, new AddressVerificationTokenService(testSecretProps),
                        healthyCatalog, healthyProvider, healthySpatial, healthyReplay, prodEnv, false
                ).validateStartupReadiness());
        assertTrue(exTestSecret.getMessage().contains("placeholder"));

        // 2. Classpath fallback disallowed in ENFORCE
        AddressVerificationProperties okProps = readyEnforceProps();
        IllegalStateException exFallback = assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        okProps, new AddressVerificationTokenService(okProps),
                        healthyCatalog, healthyProvider, healthySpatial, healthyReplay, prodEnv, true
                ).validateStartupReadiness());
        assertTrue(exFallback.getMessage().contains("allow-classpath-fallback"));

        // 3. Token enforcement flag disabled
        AddressVerificationProperties noTokenProps = readyEnforceProps();
        noTokenProps.setRequireVerificationToken(false);
        assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        noTokenProps, new AddressVerificationTokenService(noTokenProps),
                        healthyCatalog, healthyProvider, healthySpatial, healthyReplay, prodEnv, false
                ).validateStartupReadiness());

        // 4. Polygon boundary check enabled while spatial provider unavailable fails fast
        AddressVerificationProperties strictPolyProps = readyEnforceProps();
        strictPolyProps.setRequirePolygonBoundary(true);
        SpatialBoundaryChecker unavailableSpatial = mock(SpatialBoundaryChecker.class);
        when(unavailableSpatial.isAvailable()).thenReturn(false);
        assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        strictPolyProps, new AddressVerificationTokenService(strictPolyProps),
                        healthyCatalog, healthyProvider, unavailableSpatial, healthyReplay, prodEnv, false
                ).validateStartupReadiness());

        // 5. Durable PostgreSQL replay ledger missing (P0-1 blocker check)
        AddressTokenReplayGuard missingLedger = mock(AddressTokenReplayGuard.class);
        when(missingLedger.isDurableLedgerReady()).thenReturn(false);
        IllegalStateException exReplay = assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        okProps, new AddressVerificationTokenService(okProps),
                        healthyCatalog, healthyProvider, healthySpatial, missingLedger, prodEnv, false
                ).validateStartupReadiness());
        assertTrue(exReplay.getMessage().contains("consumed_address_tokens"));

        // 6. Staging/prod missing backend GOOGLE_PLACES_API_KEY in ENFORCE mode blocks startup
        AddressVerificationProperties missingKeyProps = readyEnforceProps();
        missingKeyProps.setProvider("GOOGLE_PLACES");
        missingKeyProps.setGooglePlacesApiKey("");
        Environment stagingEnv = mock(Environment.class);
        when(stagingEnv.getActiveProfiles()).thenReturn(new String[]{"staging"});
        com.nexus.user.infrastructure.address.GooglePlacesAddressProvider unconfiguredGoogle =
                new com.nexus.user.infrastructure.address.GooglePlacesAddressProvider(missingKeyProps, healthyCatalog);
        IllegalStateException exMissingKey = assertThrows(IllegalStateException.class, () ->
                new AddressVerificationStartupValidator(
                        missingKeyProps, new AddressVerificationTokenService(missingKeyProps),
                        healthyCatalog, unconfiguredGoogle, unavailableSpatial, healthyReplay, stagingEnv, false
                ).validateStartupReadiness());
        assertTrue(exMissingKey.getMessage().contains("unavailable") || exMissingKey.getMessage().contains("not configured"));
    }
}
