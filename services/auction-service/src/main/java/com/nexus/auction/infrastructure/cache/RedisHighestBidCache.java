package com.nexus.auction.infrastructure.cache;

import com.nexus.auction.application.port.out.HighestBidCache;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Component
public class RedisHighestBidCache implements HighestBidCache {
    private static final Logger log = LoggerFactory.getLogger(RedisHighestBidCache.class);
    private static final String KEY = "auction:%s:highest"; // namespace theo service
    private final StringRedisTemplate redis;

    @Autowired
    public RedisHighestBidCache(@Autowired(required = false) StringRedisTemplate redis) { this.redis = redis; }

    @Override
    public void put(UUID auctionId, BigDecimal amount, UUID bidderId) {
        if (auctionId == null || amount == null || redis == null) {
            return;
        }
        try {
            redis.opsForValue().set(KEY.formatted(auctionId), amount.toPlainString() + ":" + bidderId, Duration.ofHours(24));
        } catch (Exception ex) {
            log.warn("Redis highest-bid cache unavailable during put({}): {}", auctionId, ex.getMessage());
        }
    }
}
