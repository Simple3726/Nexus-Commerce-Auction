package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.address.AddressSuggestionRateLimiter;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AddressSuggestionRateLimiterTest {

    @Test
    @DisplayName("Local fallback counters are strictly bounded and reject unique-key floods safely")
    void localFallback_isBoundedAndRejectsUniqueKeyFlood() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setSuggestionRateLimitPerMinute(5);
        props.setMaxLocalRateLimitEntries(20);

        Instant fixed = Instant.parse("2026-11-20T01:00:10Z");
        Clock fixedClock = Clock.fixed(fixed, ZoneOffset.UTC);
        AddressSuggestionRateLimiter limiter = new AddressSuggestionRateLimiter(props, null, fixedClock);

        for (int i = 0; i < 20; i++) {
            limiter.checkAndConsume("user:" + i);
        }

        // Existing tracked caller can still consume up to its per-minute quota
        limiter.checkAndConsume("user:0");

        // New unknown caller beyond maxLocalRateLimitEntries in same window fails safe with USR_ADDRESS_RATE_LIMITED
        BusinessException overflow = assertThrows(
                BusinessException.class,
                () -> limiter.checkAndConsume("attacker-flood-key")
        );
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, overflow.getErrorCode());
    }

    @Test
    @DisplayName("Minute window rollover evicts stale local entries and restores capacity")
    void minuteRollover_evictsStaleEntriesAndRestoresCapacity() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setSuggestionRateLimitPerMinute(3);
        props.setMaxLocalRateLimitEntries(16);

        AtomicInteger minuteOffset = new AtomicInteger(0);
        Instant base = Instant.parse("2026-11-20T01:00:10Z");
        Clock advancingClock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return base.plusSeconds(minuteOffset.get() * 60L); }
        };

        AddressSuggestionRateLimiter limiter = new AddressSuggestionRateLimiter(props, null, advancingClock);
        for (int i = 0; i < 16; i++) {
            limiter.checkAndConsume("user:" + i);
        }
        assertThrows(BusinessException.class, () -> limiter.checkAndConsume("extra-user"));

        // Advance 1 minute -> stale entries evicted automatically
        minuteOffset.set(1);
        assertDoesNotThrow(() -> limiter.checkAndConsume("extra-user-next-minute"));
    }

    @Test
    @DisplayName("Redis failure falls back to bounded local counter without unbounded memory growth")
    @SuppressWarnings("unchecked")
    void redisOutage_fallsBackToBoundedLocalCounter() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setSuggestionRateLimitPerMinute(2);
        props.setMaxLocalRateLimitEntries(16);

        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.increment(anyString())).thenThrow(new RuntimeException("Redis down"));

        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:10Z"), ZoneOffset.UTC);
        AddressSuggestionRateLimiter limiter = new AddressSuggestionRateLimiter(props, redis, fixedClock);

        limiter.checkAndConsume("user:a");
        limiter.checkAndConsume("user:a");
        BusinessException ex = assertThrows(BusinessException.class, () -> limiter.checkAndConsume("user:a"));
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, ex.getErrorCode());
    }

    @Test
    @DisplayName("Concurrent callers respect limit without throwing concurrency errors")
    void concurrentAccess_respectsPerCallerLimitSafely() throws Exception {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setSuggestionRateLimitPerMinute(10);
        props.setMaxLocalRateLimitEntries(32);

        Clock fixedClock = Clock.fixed(Instant.parse("2026-11-20T01:00:10Z"), ZoneOffset.UTC);
        AddressSuggestionRateLimiter limiter = new AddressSuggestionRateLimiter(props, null, fixedClock);

        int threads = 20;
        var executor = Executors.newFixedThreadPool(8);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Callable<Boolean>> tasks = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            tasks.add(() -> {
                startGate.await();
                try {
                    limiter.checkAndConsume("shared-caller");
                    return true;
                } catch (BusinessException ex) {
                    assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, ex.getErrorCode());
                    return false;
                }
            });
        }
        startGate.countDown();
        List<Future<Boolean>> futures = executor.invokeAll(tasks);
        executor.shutdown();

        int allowed = 0;
        for (Future<Boolean> f : futures) {
            if (f.get()) allowed++;
        }
        assertEquals(10, allowed);
    }
}
