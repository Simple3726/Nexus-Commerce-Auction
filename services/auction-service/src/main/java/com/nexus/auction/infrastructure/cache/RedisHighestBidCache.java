package com.nexus.auction.infrastructure.cache;

import com.nexus.auction.application.port.out.HighestBidCache;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Component
public class RedisHighestBidCache implements HighestBidCache {
    private static final String KEY = "auction:%s:highest"; // namespace theo service
    private final StringRedisTemplate redis;

    public RedisHighestBidCache(StringRedisTemplate redis) { this.redis = redis; }

    @Override
    public void put(UUID auctionId, BigDecimal amount, UUID bidderId) {
        redis.opsForValue().set(KEY.formatted(auctionId), amount.toPlainString() + ":" + bidderId, Duration.ofHours(24));
    }
}
