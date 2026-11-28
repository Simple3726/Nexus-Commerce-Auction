package com.nexus.user.infrastructure.persistence;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.CanonicalAddressFingerprint;
import com.nexus.user.domain.model.address.GeoBoundingBox;
import com.nexus.user.infrastructure.address.AddressTokenReplayGuard;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class V18AddressTokenReplayLedgerIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private AddressTokenReplayGuard replayGuard;

    @Autowired
    private AddressVerificationProperties properties;

    @Autowired
    private UserJpaRepository userJpaRepository;

    @Autowired
    private UserAddressJpaRepository userAddressJpaRepository;

    @Test
    @DisplayName("Flyway V18 creates user_svc.consumed_address_tokens schema, indexes, and purpose CHECK constraint")
    void flywayV18_schemaIndexesAndConstraintsReady() {
        assertTrue(replayGuard.isDurableLedgerReady());

        Integer indexCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes
                WHERE schemaname = 'user_svc'
                  AND tablename = 'consumed_address_tokens'
                  AND indexname IN (
                      'idx_consumed_address_tokens_expires_at',
                      'idx_consumed_address_tokens_user_consumed'
                  )
                """,
                Integer.class
        );
        assertEquals(2, indexCount);

        assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        """
                        INSERT INTO user_svc.consumed_address_tokens (jti, user_id, purpose, expires_at)
                        VALUES (?, ?, ?, ?)
                        """,
                        UUID.randomUUID().toString(),
                        UUID.randomUUID(),
                        "INVALID_PURPOSE",
                        OffsetDateTime.now(ZoneOffset.UTC).plusMinutes(5)
                ));
    }

    @Test
    @DisplayName("Committed consumption persists and blocks sequential replay across independent pod instances even without Redis")
    void committedTokenBlocksSequentialAndCrossPodReplayWithoutRedis() {
        UUID userId = UUID.randomUUID();
        String jti = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plusSeconds(300);

        transactionTemplate.executeWithoutResult(status ->
                replayGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt)
        );

        Integer storedCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class,
                jti
        );
        assertEquals(1, storedCount);

        // Same instance rejects sequential reuse
        BusinessException sameInstanceEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        replayGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt)
                ));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, sameInstanceEx.getErrorCode());

        // Second independent guard instance (simulating another pod or restarted app; zero Redis) rejects reuse
        AddressTokenReplayGuard secondPodGuard = new AddressTokenReplayGuard(properties, jdbcTemplate);
        assertTrue(secondPodGuard.isDurableLedgerReady());
        BusinessException crossPodEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        secondPodGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt)
                ));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, crossPodEx.getErrorCode());
    }

    @Test
    @DisplayName("Concurrent PostgreSQL threads racing on the same jti let exactly one winner commit and reject all losers")
    void concurrentPostgresThreads_singleWinnerOnly() throws Exception {
        UUID userId = UUID.randomUUID();
        String raceJti = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plusSeconds(300);

        int threads = 6;
        var executor = Executors.newFixedThreadPool(threads);
        CountDownLatch gate = new CountDownLatch(1);
        List<Callable<Boolean>> racers = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            racers.add(() -> {
                gate.await();
                try {
                    transactionTemplate.executeWithoutResult(status ->
                            replayGuard.consumeToken(raceJti, userId, "STORE_REGISTRATION", expiresAt)
                    );
                    return true;
                } catch (BusinessException ex) {
                    assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, ex.getErrorCode());
                    return false;
                }
            });
        }
        gate.countDown();
        int wins = 0;
        for (Future<Boolean> future : executor.invokeAll(racers)) {
            if (future.get()) {
                wins++;
            }
        }
        executor.shutdown();
        assertEquals(1, wins);
    }

    @Test
    @DisplayName("Rolled-back transaction and failed business write atomically release token so retry succeeds")
    void failedBusinessWriteAfterConsume_rollsBackTokenForCleanRetry() {
        UserJpaEntity user = userJpaRepository.save(UserJpaEntity.builder()
                .email("v18-" + UUID.randomUUID() + "@nexus.vn")
                .passwordHash("hashed")
                .fullName("Replay Ledger User")
                .role("BUYER")
                .status("ACTIVE")
                .active(true)
                .build());

        String retryJti = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plusSeconds(300);

        // 1. Explicit transaction rollback releases consumed token
        transactionTemplate.executeWithoutResult(status -> {
            replayGuard.consumeToken(retryJti, user.getId(), "USER_ADDRESS", expiresAt);
            status.setRollbackOnly();
        });
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class,
                retryJti
        ));

        // 2. Failed DB write AFTER consumeToken rolls back both address row and consumed_address_tokens row
        assertThrows(DataIntegrityViolationException.class, () ->
                transactionTemplate.executeWithoutResult(status -> {
                    replayGuard.consumeToken(retryJti, user.getId(), "USER_ADDRESS", expiresAt);
                    // Violates chk_user_addresses_verified_evidence (VERIFIED without evidence)
                    userAddressJpaRepository.saveAndFlush(UserAddressJpaEntity.builder()
                            .userId(user.getId())
                            .label("Fail Write")
                            .recipientName("Test")
                            .phoneNumber("0901234567")
                            .province("Thành phố Hồ Chí Minh")
                            .ward("Phường Bến Thành")
                            .streetAddress("123 Lê Lợi")
                            .fullAddress("123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                            .country("Vietnam")
                            .verificationStatus("VERIFIED")
                            .build());
                }));

        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class,
                retryJti
        ));

        // 3. Clean retry succeeds and then blocks subsequent replay
        transactionTemplate.executeWithoutResult(status -> {
            replayGuard.consumeToken(retryJti, user.getId(), "USER_ADDRESS", expiresAt);
            userAddressJpaRepository.saveAndFlush(UserAddressJpaEntity.builder()
                    .userId(user.getId())
                    .label("Retry Success")
                    .recipientName("Test")
                    .phoneNumber("0901234567")
                    .province("Thành phố Hồ Chí Minh")
                    .ward("Phường Bến Thành")
                    .streetAddress("123 Lê Lợi")
                    .fullAddress("123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                    .country("Vietnam")
                    .verificationStatus("UNVERIFIED")
                    .build());
        });

        BusinessException afterCommitEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        replayGuard.consumeToken(retryJti, user.getId(), "USER_ADDRESS", expiresAt)
                ));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, afterCommitEx.getErrorCode());
    }

    @Test
    @DisplayName("Missing transaction, unreachable DB, and expired token fail closed cleanly")
    void missingTransactionUnreachableDbAndExpiredToken_failClosed() {
        UUID userId = UUID.randomUUID();
        Instant future = Instant.now().plusSeconds(300);

        // Missing active transaction fails closed
        BusinessException noTxEx = assertThrows(BusinessException.class, () ->
                replayGuard.consumeToken(UUID.randomUUID().toString(), userId, "SELLER_REGISTRATION", future));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, noTxEx.getErrorCode());

        // Expired token past skew window fails tampered before hitting DB
        long skew = Math.max(0L, properties.getAllowedClockSkewSeconds());
        Instant expired = Instant.now().minusSeconds(skew + 60);
        BusinessException expiredEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        replayGuard.consumeToken(UUID.randomUUID().toString(), userId, "USER_ADDRESS", expired)
                ));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, expiredEx.getErrorCode());

        // Unreachable PostgreSQL DataSource fails closed and never falls back silently
        DriverManagerDataSource deadDs = new DriverManagerDataSource(
                "jdbc:postgresql://127.0.0.1:1/nonexistent",
                "dead",
                "dead"
        );
        AddressTokenReplayGuard brokenDbGuard = new AddressTokenReplayGuard(properties, new JdbcTemplate(deadDs));
        assertFalse(brokenDbGuard.isDurableLedgerReady());

        BusinessException brokenDbEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        brokenDbGuard.consumeToken(UUID.randomUUID().toString(), userId, "USER_ADDRESS", future)
                ));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, brokenDbEx.getErrorCode());
    }

    @Test
    @DisplayName("purgeExpiredTokens removes rows past skew window while keeping non-expired and in-skew rows blocked")
    void purgeExpiredTokens_preservesInSkewAndValidTokens() {
        Instant fixedNow = Instant.parse("2026-11-20T05:00:00Z");
        Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);
        AddressVerificationProperties localProps = new AddressVerificationProperties();
        localProps.setAllowedClockSkewSeconds(30L);
        AddressTokenReplayGuard timedGuard = new AddressTokenReplayGuard(localProps, jdbcTemplate, fixedClock);

        String oldExpiredJti = "old-" + UUID.randomUUID();
        String inSkewJti = "skew-" + UUID.randomUUID();
        String futureJti = "future-" + UUID.randomUUID();

        // Insert directly so we control exact timestamps around skew boundary
        jdbcTemplate.update(
                """
                INSERT INTO user_svc.consumed_address_tokens (jti, user_id, purpose, expires_at, consumed_at)
                VALUES (?, ?, 'USER_ADDRESS', ?, ?),
                       (?, ?, 'USER_ADDRESS', ?, ?),
                       (?, ?, 'USER_ADDRESS', ?, ?)
                """,
                oldExpiredJti, UUID.randomUUID(), OffsetDateTime.ofInstant(fixedNow.minusSeconds(35), ZoneOffset.UTC), OffsetDateTime.ofInstant(fixedNow.minusSeconds(300), ZoneOffset.UTC),
                inSkewJti, UUID.randomUUID(), OffsetDateTime.ofInstant(fixedNow.minusSeconds(10), ZoneOffset.UTC), OffsetDateTime.ofInstant(fixedNow.minusSeconds(120), ZoneOffset.UTC),
                futureJti, UUID.randomUUID(), OffsetDateTime.ofInstant(fixedNow.plusSeconds(120), ZoneOffset.UTC), OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC)
        );

        int deleted = timedGuard.purgeExpiredTokens();
        assertTrue(deleted >= 1);

        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class, oldExpiredJti));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class, inSkewJti));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class, futureJti));

        // Cleanup inserted test rows for isolation
        jdbcTemplate.update(
                "DELETE FROM user_svc.consumed_address_tokens WHERE jti IN (?, ?)",
                inSkewJti, futureJti
        );
    }

    @Test
    @DisplayName("G2 Scenario 16: Signed PCT (typ=PCT) enforces single-use replay & rollback protection on PostgreSQL")
    void pctToken_postgresqlReplayAndRollbackProtection() throws Exception {
        UserJpaEntity user = userJpaRepository.save(UserJpaEntity.builder()
                .email("pct-" + UUID.randomUUID() + "@nexus.vn")
                .passwordHash("hashed")
                .fullName("PCT Replay User")
                .role("BUYER")
                .status("ACTIVE")
                .active(true)
                .build());

        AddressVerificationProperties signingProps = new AddressVerificationProperties();
        signingProps.setHmacSecret("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
        AddressVerificationTokenService tokenService = new AddressVerificationTokenService(
                signingProps, Clock.systemUTC(), new ObjectMapper()
        );

        String textFp = CanonicalAddressFingerprint.computeTextOnly(
                "Vietnam", "VN-79", "VN-79-26743", "123/45 Hẻm 12 Lê Văn Sỹ", null
        );
        AddressVerificationTokenService.IssuedVerificationToken pct = tokenService.mintPinChallengeToken(
                user.getId(),
                "USER_ADDRESS",
                "GOOGLE_PLACES",
                "ChIJ-pct-pg-1",
                textFp,
                "VN-79",
                "VN-79-26743",
                new java.math.BigDecimal("10.7890000"),
                new java.math.BigDecimal("106.6780000"),
                300,
                new GeoBoundingBox(
                        new java.math.BigDecimal("10.7850"),
                        new java.math.BigDecimal("106.6740"),
                        new java.math.BigDecimal("10.7930"),
                        new java.math.BigDecimal("106.6820")
                ),
                "vn-2level-2026.09"
        );

        AddressVerificationTokenService.VerifiedPinChallengeClaims claims = tokenService.verifyPinChallengeToken(
                pct.token(), user.getId(), "USER_ADDRESS", "VN-79", "VN-79-26743", textFp, "vn-2level-2026.09"
        );
        assertEquals("VN-79", claims.provinceCode());
        assertEquals(300, claims.maxRadiusMeters());

        // Rollback releases PCT jti
        transactionTemplate.executeWithoutResult(status -> {
            replayGuard.consumeToken(claims.jti(), user.getId(), "USER_ADDRESS", claims.expiresAt());
            status.setRollbackOnly();
        });
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.consumed_address_tokens WHERE jti = ?",
                Integer.class, claims.jti()
        ));

        // Commit consumes PCT jti; replay is rejected
        transactionTemplate.executeWithoutResult(status ->
                replayGuard.consumeToken(claims.jti(), user.getId(), "USER_ADDRESS", claims.expiresAt())
        );
        BusinessException replayEx = assertThrows(BusinessException.class, () ->
                transactionTemplate.executeWithoutResult(status ->
                        replayGuard.consumeToken(claims.jti(), user.getId(), "USER_ADDRESS", claims.expiresAt())
                )
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, replayEx.getErrorCode());

        // Concurrent PostgreSQL threads racing on the same fresh PCT jti: 1 winner, rest rejected
        AddressVerificationTokenService.IssuedVerificationToken concurrentPct = tokenService.mintPinChallengeToken(
                user.getId(), "USER_ADDRESS", "GOOGLE_PLACES", "ChIJ-pct-pg-race",
                textFp, "VN-79", "VN-79-26743",
                new java.math.BigDecimal("10.7890000"), new java.math.BigDecimal("106.6780000"),
                300, null, "vn-2level-2026.09"
        );
        var concurrentClaims = tokenService.verifyPinChallengeToken(
                concurrentPct.token(), user.getId(), "USER_ADDRESS", "VN-79", "VN-79-26743", textFp, "vn-2level-2026.09"
        );
        int threads = 6;
        var executor = Executors.newFixedThreadPool(threads);
        CountDownLatch gate = new CountDownLatch(1);
        List<Callable<Boolean>> racers = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            racers.add(() -> {
                gate.await();
                try {
                    transactionTemplate.executeWithoutResult(status ->
                            replayGuard.consumeToken(concurrentClaims.jti(), user.getId(), "USER_ADDRESS", concurrentClaims.expiresAt())
                    );
                    return true;
                } catch (BusinessException ex) {
                    assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, ex.getErrorCode());
                    return false;
                }
            });
        }
        gate.countDown();
        int pctWins = 0;
        for (Future<Boolean> f : executor.invokeAll(racers)) {
            if (f.get()) pctWins++;
        }
        executor.shutdown();
        assertEquals(1, pctWins);

        jdbcTemplate.update(
                "DELETE FROM user_svc.consumed_address_tokens WHERE jti IN (?, ?)",
                claims.jti(), concurrentClaims.jti()
        );
    }
}
