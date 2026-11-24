package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.CanonicalAddressFingerprint;
import com.nexus.user.infrastructure.address.AddressTokenReplayGuard;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class AddressVerificationTokenServiceTest {

    private static final String TEST_SECRET = "test-only-address-verification-hmac-secret-0123456789";
    private static final String ROTATED_SECRET = "test-only-rotated-new-hmac-secret-0123456789abcdef";
    private static final String PROVIDER = "GOOGLE_PLACES";
    private static final String PLACE_ID = "place-123";
    private static final String CATALOG_VERSION = "vn-2level-2025.1";

    private static String sampleFingerprint() {
        return CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "123 Đường Lê Lợi",
                "Apartment 201", new BigDecimal("10.772510"), new BigDecimal("106.698020"),
                PROVIDER, PLACE_ID
        );
    }

    private static AddressVerificationProperties propsWithSecret(String secret) {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setHmacSecret(secret);
        props.setHmacKeyId("k-test-1");
        props.setEvidenceTtlSeconds(600L);
        props.setAllowedClockSkewSeconds(30L);
        return props;
    }

    @Test
    @DisplayName("Valid token verifies cleanly for all allowlisted purposes and binds actor, provider, placeId, fingerprint, catalogVersion")
    void mintAndVerify_validAllAllowedPurposes() {
        UUID actorId = UUID.randomUUID();
        String fp = sampleFingerprint();
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        AddressVerificationTokenService svc = new AddressVerificationTokenService(
                propsWithSecret(TEST_SECRET), fixedClock, new ObjectMapper()
        );

        for (String purpose : AddressVerificationTokenService.ALLOWED_PURPOSES) {
            var issued = svc.mintToken(actorId, purpose, PROVIDER, PLACE_ID, fp, CATALOG_VERSION);
            assertNotNull(issued.token());
            assertNotNull(issued.jti());
            assertEquals(Instant.parse("2026-11-20T01:10:00Z"), issued.expiresAt());

            var claims = svc.verifyToken(issued.token(), actorId, purpose, PROVIDER, PLACE_ID, fp, CATALOG_VERSION);
            assertEquals(actorId, claims.sub());
            assertEquals(purpose, claims.purpose());
            assertEquals(issued.jti(), claims.jti());
            assertEquals("k-test-1", claims.kid());
        }
    }

    @Test
    @DisplayName("Disallowed purpose is rejected with USR_VALIDATION_FAILED on minting")
    void mint_disallowedPurpose_rejected() {
        AddressVerificationTokenService svc = new AddressVerificationTokenService(propsWithSecret(TEST_SECRET));
        BusinessException ex = assertThrows(BusinessException.class, () ->
                svc.mintToken(UUID.randomUUID(), "ORDER_SHIPPING_BYPASS", PROVIDER, PLACE_ID, sampleFingerprint(), CATALOG_VERSION));
        assertEquals(UserErrorCode.USR_VALIDATION_FAILED, ex.getErrorCode());
    }

    @Test
    @DisplayName("Keys shorter than 256 bits (32 bytes) fail closed and whitespace padding is consistently normalized")
    void secretStrengthAndNormalization() {
        AddressVerificationProperties shortProps = propsWithSecret("short-16-bytes!!");
        AddressVerificationTokenService shortSvc = new AddressVerificationTokenService(shortProps);
        assertFalse(shortSvc.isSigningConfigured());
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                assertThrows(BusinessException.class, () ->
                        shortSvc.mintToken(UUID.randomUUID(), "USER_ADDRESS", PROVIDER, PLACE_ID, sampleFingerprint(), CATALOG_VERSION))
                        .getErrorCode());

        // Whitespace around a valid >=32-byte key is stripped consistently across mint & verify
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        UUID actorId = UUID.randomUUID();
        String fp = sampleFingerprint();
        AddressVerificationTokenService paddedSvc = new AddressVerificationTokenService(
                propsWithSecret("  " + TEST_SECRET + "\n"), fixedClock, new ObjectMapper()
        );
        AddressVerificationTokenService cleanSvc = new AddressVerificationTokenService(
                propsWithSecret(TEST_SECRET), fixedClock, new ObjectMapper()
        );
        String token = paddedSvc.mintToken(actorId, "USER_ADDRESS", PROVIDER, PLACE_ID, fp, CATALOG_VERSION).token();
        assertDoesNotThrow(() -> cleanSvc.verifyToken(
                token, actorId, "USER_ADDRESS", PROVIDER, PLACE_ID, fp, CATALOG_VERSION));
    }

    @Test
    @DisplayName("Tampered signature, tampered payload, malformed token, cross-user, cross-purpose, and stale catalogVersion are rejected")
    void verify_tamperedWrongUserWrongPurposeWrongCatalog_rejected() {
        UUID actorA = UUID.randomUUID();
        UUID actorB = UUID.randomUUID();
        String fp = sampleFingerprint();
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        AddressVerificationTokenService svc = new AddressVerificationTokenService(
                propsWithSecret(TEST_SECRET), fixedClock, new ObjectMapper()
        );

        String token = svc.mintToken(actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                PROVIDER, PLACE_ID, fp, CATALOG_VERSION).token();

        String badSig = token.substring(0, token.length() - 2) + (token.endsWith("AA") ? "BB" : "AA");
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> svc.verifyToken(
                        badSig, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION))
                        .getErrorCode());

        assertThrows(BusinessException.class, () -> svc.verifyToken(
                "not.valid", actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                token + ".", actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));

        // Oversized token rejected
        String huge = token + "a".repeat(2100);
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                huge, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));

        // Cross-user rejected
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> svc.verifyToken(
                        token, actorB, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION))
                        .getErrorCode());

        // Cross-purpose rejected
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> svc.verifyToken(
                        token, actorA, AddressVerificationTokenService.PURPOSE_STORE_REGISTRATION, PROVIDER, PLACE_ID, fp, CATALOG_VERSION))
                        .getErrorCode());

        // Provider / placeId / fingerprint / catalog version mismatch
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                token, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, "VIETMAP", PLACE_ID, fp, CATALOG_VERSION));
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                token, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, "other-place", fp, CATALOG_VERSION));
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                token, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, "deadbeef", CATALOG_VERSION));
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                token, actorA, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, "vn-2level-2026.9"));
    }

    @Test
    @DisplayName("Expired token and future-issued token outside clock skew fail verification cleanly")
    void verify_expiredAndFutureToken_rejected() {
        UUID actorId = UUID.randomUUID();
        String fp = sampleFingerprint();
        AtomicLong offsetSeconds = new AtomicLong(0);
        Instant base = Instant.parse("2026-11-20T01:00:00Z");
        Clock mutableClock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return base.plusSeconds(offsetSeconds.get()); }
        };

        AddressVerificationProperties props = propsWithSecret(TEST_SECRET);
        props.setEvidenceTtlSeconds(120L);
        props.setAllowedClockSkewSeconds(10L);
        AddressVerificationTokenService svc = new AddressVerificationTokenService(props, mutableClock, new ObjectMapper());

        String token = svc.mintToken(actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                PROVIDER, PLACE_ID, fp, CATALOG_VERSION).token();

        offsetSeconds.set(135);
        BusinessException expiredEx = assertThrows(AddressVerificationTokenService.ExpiredTokenException.class, () ->
                svc.verifyToken(token, actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, expiredEx.getErrorCode());

        offsetSeconds.set(200);
        String futureToken = svc.mintToken(actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                PROVIDER, PLACE_ID, fp, CATALOG_VERSION).token();
        offsetSeconds.set(100);
        assertThrows(BusinessException.class, () -> svc.verifyToken(
                futureToken, actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));
    }

    @Test
    @DisplayName("Key rotation strictly validates header.kid against active and previous key IDs and rejects wrong/retired kids")
    void keyRotation_strictKidValidationAndRejection() {
        UUID actorId = UUID.randomUUID();
        String fp = sampleFingerprint();
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);

        AddressVerificationTokenService oldSvc = new AddressVerificationTokenService(
                propsWithSecret(TEST_SECRET), fixedClock, new ObjectMapper()
        );
        String oldToken = oldSvc.mintToken(actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                PROVIDER, PLACE_ID, fp, CATALOG_VERSION).token();

        // Active key k-test-2 with explicit previous key id k-test-1 -> oldToken accepts
        AddressVerificationProperties rotatedProps = propsWithSecret(ROTATED_SECRET);
        rotatedProps.setHmacKeyId("k-test-2");
        rotatedProps.setHmacPreviousKeyId("k-test-1");
        rotatedProps.setHmacPreviousSecret(TEST_SECRET);
        AddressVerificationTokenService rotatedSvc = new AddressVerificationTokenService(
                rotatedProps, fixedClock, new ObjectMapper()
        );
        assertDoesNotThrow(() -> rotatedSvc.verifyToken(
                oldToken, actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION));

        // Same previous secret WITHOUT matching hmacPreviousKeyId -> MUST reject unknown/retired kid!
        AddressVerificationProperties mismatchedPrevKidProps = propsWithSecret(ROTATED_SECRET);
        mismatchedPrevKidProps.setHmacKeyId("k-test-2");
        mismatchedPrevKidProps.setHmacPreviousKeyId("k-wrong-old");
        mismatchedPrevKidProps.setHmacPreviousSecret(TEST_SECRET);
        AddressVerificationTokenService mismatchedPrevKidSvc = new AddressVerificationTokenService(
                mismatchedPrevKidProps, fixedClock, new ObjectMapper()
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> mismatchedPrevKidSvc.verifyToken(
                        oldToken, actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION))
                        .getErrorCode());

        // Token claiming unknown kid fails even if signed by an attacker or stale config
        String bogusHeaderB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"alg\":\"HS256\",\"typ\":\"AVT\",\"kid\":\"rogue-kid\"}".getBytes(StandardCharsets.UTF_8));
        String[] parts = oldToken.split("\\.");
        String forgedHeaderToken = bogusHeaderB64 + "." + parts[1] + "." + parts[2];
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> rotatedSvc.verifyToken(
                        forgedHeaderToken, actorId, AddressVerificationTokenService.PURPOSE_USER_ADDRESS, PROVIDER, PLACE_ID, fp, CATALOG_VERSION))
                        .getErrorCode());
    }

    @Test
    @DisplayName("Missing HMAC secret fails closed without leaking secret material")
    void missingSecret_failsClosedWithoutSecretLeak() {
        AddressVerificationProperties emptyProps = new AddressVerificationProperties();
        AddressVerificationTokenService svc = new AddressVerificationTokenService(emptyProps);

        assertFalse(svc.isSigningConfigured());
        BusinessException mintEx = assertThrows(BusinessException.class, () ->
                svc.mintToken(UUID.randomUUID(), "USER_ADDRESS", PROVIDER, PLACE_ID, sampleFingerprint(), CATALOG_VERSION));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, mintEx.getErrorCode());
        assertFalse(mintEx.getMessage().contains(TEST_SECRET));

        BusinessException verifyEx = assertThrows(BusinessException.class, () ->
                svc.verifyToken("a.b.c", UUID.randomUUID(), "USER_ADDRESS", PROVIDER, PLACE_ID, sampleFingerprint(), CATALOG_VERSION));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, verifyEx.getErrorCode());
    }

    @Test
    @DisplayName("Unit-test in-memory replay guard blocks committed token reuse, releases rolled-back transactions for retry, and handles concurrent races safely")
    void replayGuard_txCommitRollbackAndConcurrentSafety() throws Exception {
        AddressVerificationProperties props = propsWithSecret(TEST_SECRET);
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        AddressTokenReplayGuard guard = AddressTokenReplayGuard.inMemoryForUnitTest(props, fixedClock);
        assertFalse(guard.isDurableLedgerReady());
        UUID userId = UUID.randomUUID();
        Instant exp = fixedClock.instant().plusSeconds(300);

        String rollbackJti = UUID.randomUUID().toString();
        TransactionSynchronizationManager.initSynchronization();
        try {
            guard.consumeToken(rollbackJti, userId, "USER_ADDRESS", exp);
            for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
                sync.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
            }
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }

        TransactionSynchronizationManager.initSynchronization();
        try {
            assertDoesNotThrow(() -> guard.consumeToken(rollbackJti, userId, "USER_ADDRESS", exp));
            for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
                sync.afterCompletion(TransactionSynchronization.STATUS_COMMITTED);
            }
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }

        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class,
                        () -> guard.consumeToken(rollbackJti, userId, "USER_ADDRESS", exp)).getErrorCode());

        String raceJti = UUID.randomUUID().toString();
        var executor = Executors.newFixedThreadPool(8);
        CountDownLatch gate = new CountDownLatch(1);
        List<Callable<Boolean>> racers = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            racers.add(() -> {
                gate.await();
                try {
                    guard.consumeToken(raceJti, userId, "USER_ADDRESS", exp);
                    return true;
                } catch (BusinessException ex) {
                    assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, ex.getErrorCode());
                    return false;
                }
            });
        }
        gate.countDown();
        int wins = 0;
        for (Future<Boolean> f : executor.invokeAll(racers)) {
            if (f.get()) wins++;
        }
        executor.shutdown();
        assertEquals(1, wins);
    }

    @Test
    @DisplayName("Spring runtime replay guard fails closed without JdbcTemplate, without active transaction, or on Postgres SQL errors")
    void replayGuard_runtimeLedgerFailsClosed() {
        AddressVerificationProperties props = propsWithSecret(TEST_SECRET);
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        UUID userId = UUID.randomUUID();
        Instant exp = fixedClock.instant().plusSeconds(300);

        AddressTokenReplayGuard noJdbcGuard = new AddressTokenReplayGuard(props, null, fixedClock);
        assertFalse(noJdbcGuard.isDurableLedgerReady());
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            BusinessException noDbEx = assertThrows(BusinessException.class, () ->
                    noJdbcGuard.consumeToken(UUID.randomUUID().toString(), userId, "USER_ADDRESS", exp));
            assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, noDbEx.getErrorCode());
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }

        JdbcTemplate failingJdbc = mock(JdbcTemplate.class);
        when(failingJdbc.update(anyString(), any(), any(), any(), any(), any()))
                .thenThrow(new DataAccessResourceFailureException("PostgreSQL unavailable"));
        AddressTokenReplayGuard dbGuard = new AddressTokenReplayGuard(props, failingJdbc, fixedClock);

        BusinessException noTxEx = assertThrows(BusinessException.class, () ->
                dbGuard.consumeToken(UUID.randomUUID().toString(), userId, "USER_ADDRESS", exp));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, noTxEx.getErrorCode());

        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            BusinessException sqlEx = assertThrows(BusinessException.class, () ->
                    dbGuard.consumeToken(UUID.randomUUID().toString(), userId, "USER_ADDRESS", exp));
            assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, sqlEx.getErrorCode());
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    @Test
    @DisplayName("PCT challenge binds textFingerprint & bounds and prevents AVT/PCT token type confusion")
    void pctChallenge_preventsTypeConfusionAndTextModification() {
        AddressVerificationProperties props = propsWithSecret(TEST_SECRET);
        props.setPinConfirmationTtlSeconds(900L);
        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-23T12:00:00Z"), ZoneOffset.UTC);
        AddressVerificationTokenService svc = new AddressVerificationTokenService(props, fixedClock, new ObjectMapper());

        UUID actorId = UUID.randomUUID();
        String textFp = CanonicalAddressFingerprint.computeTextOnly(
                "Vietnam", "VN-79", "VN-79-26743", "123/45 Hẻm 12 Lê Văn Sỹ", "Tầng 1"
        );
        var issuedPct = svc.mintPinChallengeToken(
                actorId, "USER_ADDRESS", "GOOGLE_PLACES", "ChIJ-alley",
                textFp, "VN-79", "VN-79-26743",
                new BigDecimal("10.7890"), new BigDecimal("106.6780"), 1500, null, CATALOG_VERSION
        );
        var claims = svc.verifyPinChallengeToken(
                issuedPct.token(), actorId, "USER_ADDRESS", "VN-79", "VN-79-26743", textFp, CATALOG_VERSION
        );
        assertEquals(1500, claims.maxRadiusMeters());

        // Type confusion: PCT cannot verify as AVT, and AVT cannot verify as PCT
        assertThrows(BusinessException.class, () ->
                svc.verifyToken(issuedPct.token(), actorId, "USER_ADDRESS", "GOOGLE_PLACES", "ChIJ-alley", sampleFingerprint(), CATALOG_VERSION));
        var issuedAvt = svc.mintToken(actorId, "USER_ADDRESS", "GOOGLE_PLACES", PLACE_ID, sampleFingerprint(), CATALOG_VERSION);
        assertThrows(BusinessException.class, () ->
                svc.verifyPinChallengeToken(issuedAvt.token(), actorId, "USER_ADDRESS", "VN-79", "VN-79-26743", textFp, CATALOG_VERSION));
    }
}
