package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class AddressSuggestionRateLimiter {

    private final AddressVerificationProperties properties;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;
    private final Map<String, WindowCounter> localCounters = new ConcurrentHashMap<>();

    private record WindowCounter(long epochMinute, AtomicInteger count) {}

    @Autowired
    public AddressSuggestionRateLimiter(
            AddressVerificationProperties properties,
            @Autowired(required = false) StringRedisTemplate redisTemplate
    ) {
        this(properties, redisTemplate, Clock.systemUTC());
    }

    public AddressSuggestionRateLimiter(
            AddressVerificationProperties properties,
            StringRedisTemplate redisTemplate,
            Clock clock
    ) {
        this.properties = properties;
        this.redisTemplate = redisTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public void checkAndConsume(String callerKey) {
        int limit = Math.max(1, properties.getSuggestionRateLimitPerMinute());
        long currentMinute = clock.instant().getEpochSecond() / 60;
        String safeCaller = (callerKey == null || callerKey.isBlank()) ? "anonymous" : callerKey.trim();

        if (redisTemplate != null) {
            try {
                String redisKey = "addr:suggest:rl:" + safeCaller + ":" + currentMinute;
                Long count = redisTemplate.opsForValue().increment(redisKey);
                if (count != null && count == 1L) {
                    redisTemplate.expire(redisKey, Duration.ofSeconds(65));
                }
                if (count != null && count > limit) {
                    throw new BusinessException(UserErrorCode.USR_ADDRESS_RATE_LIMITED);
                }
                return;
            } catch (BusinessException ex) {
                throw ex;
            } catch (Exception ignored) {
                // Fall back to bounded in-memory counter if Redis is unreachable in local/dev
            }
        }

        int maxEntries = Math.max(16, properties.getMaxLocalRateLimitEntries());
        WindowCounter existing = localCounters.get(safeCaller);
        if (existing == null && localCounters.size() >= maxEntries) {
            evictExpiredEntries(currentMinute);
        }

        WindowCounter counter = localCounters.compute(safeCaller, (k, curr) -> {
            if (curr == null) {
                if (localCounters.size() >= maxEntries) {
                    return null;
                }
                return new WindowCounter(currentMinute, new AtomicInteger(0));
            }
            if (curr.epochMinute() != currentMinute) {
                return new WindowCounter(currentMinute, new AtomicInteger(0));
            }
            return curr;
        });

        if (counter == null) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_RATE_LIMITED,
                    "Address suggestion local rate-limiter capacity exhausted; please retry shortly"
            );
        }

        if (counter.count().incrementAndGet() > limit) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_RATE_LIMITED);
        }
    }

    private void evictExpiredEntries(long currentMinute) {
        localCounters.entrySet().removeIf(entry -> entry.getValue().epochMinute() != currentMinute);
    }

    int localEntryCount() {
        return localCounters.size();
    }
}
