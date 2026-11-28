package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Durable, transaction-coupled, concurrency-safe replay guard for address verification evidence tokens ({@code jti}).
 *
 * <p>Semantics:</p>
 * <ul>
 *   <li>Spring runtime ALWAYS uses PostgreSQL transactional ledger {@code user_svc.consumed_address_tokens} via
 *       atomic {@code INSERT ... ON CONFLICT (jti) DO NOTHING} participating directly in the active DB transaction.</li>
 *   <li>Only invoked after all deterministic validation checks have passed, preventing failed validation attempts
 *       from consuming legitimate evidence.</li>
 *   <li>Committed business writes permanently record the consumed {@code jti}; rolled-back business writes
 *       automatically roll back the {@code consumed_address_tokens} row so callers can retry cleanly.</li>
 *   <li>Fails closed when no active transaction exists, {@link JdbcTemplate} is unavailable, or the ledger query
 *       fails — never falling back silently to process-local memory in Spring runtime.</li>
 * </ul>
 */
@Slf4j
@Component
public class AddressTokenReplayGuard {

    private final AddressVerificationProperties properties;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final boolean inMemoryUnitTestMode;
    private final Map<String, Instant> unitTestTokens = new ConcurrentHashMap<>();

    @Autowired
    public AddressTokenReplayGuard(
            AddressVerificationProperties properties,
            @Autowired(required = false) JdbcTemplate jdbcTemplate
    ) {
        this(properties, jdbcTemplate, Clock.systemUTC(), false);
    }

    public AddressTokenReplayGuard(
            AddressVerificationProperties properties,
            JdbcTemplate jdbcTemplate,
            Clock clock
    ) {
        this(properties, jdbcTemplate, clock, false);
    }

    private AddressTokenReplayGuard(
            AddressVerificationProperties properties,
            JdbcTemplate jdbcTemplate,
            Clock clock,
            boolean inMemoryUnitTestMode
    ) {
        this.properties = properties != null ? properties : new AddressVerificationProperties();
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.inMemoryUnitTestMode = inMemoryUnitTestMode;
    }

    /**
     * Explicit factory strictly for isolated POJO/Mockito unit tests without a PostgreSQL DataSource.
     * Always reports {@link #isDurableLedgerReady()} as {@code false} so startup validators never treat it as durable.
     */
    public static AddressTokenReplayGuard inMemoryForUnitTest(
            AddressVerificationProperties properties,
            Clock clock
    ) {
        return new AddressTokenReplayGuard(properties, null, clock, true);
    }

    /**
     * Checks whether PostgreSQL transactional replay ledger {@code user_svc.consumed_address_tokens}
     * is present and queryable. Used by startup validator before permitting {@code ENFORCE}.
     */
    public boolean isDurableLedgerReady() {
        if (inMemoryUnitTestMode || jdbcTemplate == null) {
            return false;
        }
        try {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'user_svc' AND table_name = 'consumed_address_tokens'",
                    Integer.class
            );
            return count != null && count > 0;
        } catch (Exception ex) {
            return false;
        }
    }

    /**
     * Atomically consumes a token {@code jti} inside the caller's active PostgreSQL transaction.
     */
    public void consumeToken(String jti, UUID userId, String purpose, Instant expiresAt) {
        if (jti == null || jti.isBlank() || expiresAt == null) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Address verification token missing replay identifier"
            );
        }
        if (userId == null || purpose == null || purpose.isBlank()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Address verification token missing subject or purpose"
            );
        }

        String cleanJti = jti.trim();
        String cleanPurpose = purpose.trim();
        Instant now = clock.instant();
        long skewSeconds = Math.max(0L, properties.getAllowedClockSkewSeconds());
        Instant effectiveExpiry = expiresAt.plusSeconds(skewSeconds);
        if (!effectiveExpiry.isAfter(now)) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Address verification token has expired"
            );
        }

        if (inMemoryUnitTestMode) {
            consumeLocallyForUnitTest(cleanJti, effectiveExpiry, now);
            return;
        }

        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            log.error("Address verification token consumption rejected: no active transaction boundary");
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification replay protection requires an active transaction"
            );
        }
        if (jdbcTemplate == null) {
            log.error("Address verification token consumption failed: PostgreSQL JdbcTemplate unavailable");
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification replay ledger is unavailable"
            );
        }

        int inserted;
        try {
            inserted = jdbcTemplate.update(
                    """
                    INSERT INTO user_svc.consumed_address_tokens (jti, user_id, purpose, expires_at, consumed_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT (jti) DO NOTHING
                    """,
                    cleanJti,
                    userId,
                    cleanPurpose,
                    OffsetDateTime.ofInstant(expiresAt, ZoneOffset.UTC),
                    OffsetDateTime.ofInstant(now, ZoneOffset.UTC)
            );
        } catch (DataAccessException ex) {
            log.error("Address verification PostgreSQL replay ledger failed: {}", ex.getMessage());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification replay ledger is temporarily unavailable"
            );
        }

        if (inserted == 0) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Address verification token has already been used"
            );
        }
    }

    /**
     * Purges expired token rows strictly past their clock-skew window ({@code expires_at < now - skewSeconds}),
     * ensuring still-valid consumed tokens can never be deleted prematurely.
     */
    public int purgeExpiredTokens() {
        long skewSeconds = Math.max(0L, properties.getAllowedClockSkewSeconds());
        Instant skewCutoff = clock.instant().minusSeconds(skewSeconds);
        if (inMemoryUnitTestMode) {
            int before = unitTestTokens.size();
            unitTestTokens.entrySet().removeIf(entry -> !entry.getValue().isAfter(clock.instant()));
            return Math.max(0, before - unitTestTokens.size());
        }
        if (jdbcTemplate == null) {
            return 0;
        }
        return jdbcTemplate.update(
                "DELETE FROM user_svc.consumed_address_tokens WHERE expires_at < ?",
                OffsetDateTime.ofInstant(skewCutoff, ZoneOffset.UTC)
        );
    }

    @Scheduled(fixedDelayString = "${nexus.address.verification.replay-purge-interval-ms:900000}")
    public void scheduledPurgeExpiredTokens() {
        if (inMemoryUnitTestMode || jdbcTemplate == null) {
            return;
        }
        try {
            int purged = purgeExpiredTokens();
            if (purged > 0) {
                log.debug("Purged {} expired address verification replay ledger rows", purged);
            }
        } catch (Exception ex) {
            log.warn("Scheduled purge of consumed_address_tokens failed: {}", ex.getMessage());
        }
    }

    private void consumeLocallyForUnitTest(String jti, Instant effectiveExpiry, Instant now) {
        unitTestTokens.entrySet().removeIf(entry -> !entry.getValue().isAfter(now));

        int maxEntries = Math.max(16, properties.getMaxLocalRateLimitEntries());
        Instant peek = unitTestTokens.get(jti);
        if (peek == null && unitTestTokens.size() >= maxEntries) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_RATE_LIMITED,
                    "Address verification replay cache capacity temporarily exhausted; retry shortly"
            );
        }

        AtomicBoolean won = new AtomicBoolean(false);
        unitTestTokens.compute(jti, (k, curr) -> {
            if (curr != null && curr.isAfter(now)) {
                return curr;
            }
            won.set(true);
            return effectiveExpiry;
        });

        if (!won.get()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Address verification token has already been used or is currently being processed"
            );
        }

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        unitTestTokens.remove(jti, effectiveExpiry);
                    }
                }
            });
        }
    }
}
