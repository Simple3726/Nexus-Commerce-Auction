package com.nexus.auction.infrastructure.cache;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionBidsPageSnapshot;
import com.nexus.auction.application.dto.AuctionRoomPublicSnapshot;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Redis read-through cache ngắn hạn (mặc định TTL 3 giây, trong khoảng 2–5 giây)
 * giúp giảm tải truy vấn PostgreSQL khi nhiều người cùng xem/poll 1 phòng đấu giá.
 *
 * <ul>
 *   <li>Key phòng công khai: {@code auction:{id}:public}</li>
 *   <li>Hash danh sách bids công khai: {@code auction:{id}:bids} (field: {@code {sort}:{page}:{size}})</li>
 *   <li>Hash trạng thái đặt cọc theo user: {@code auction:{id}:deposits} (field: {@code {viewerId}})</li>
 *   <li>Khi Redis tạm gián đoạn: nuốt lỗi an toàn, kích hoạt cửa sổ backoff ngắn và fallback về DB.</li>
 *   <li>Khi gọi {@link #evict(UUID)} trong Spring transaction: tự động trì hoãn {@code DEL} tới {@code afterCommit}
 *       để tránh reader đọc dữ liệu chưa commit và ghi ngược giá trị cũ vào Redis.</li>
 * </ul>
 */
@Component
public class RedisAuctionRoomCache implements AuctionRoomCache {

    private static final Logger log = LoggerFactory.getLogger(RedisAuctionRoomCache.class);

    static final String PUBLIC_KEY_TEMPLATE = "auction:%s:public";
    static final String BIDS_HASH_KEY_TEMPLATE = "auction:%s:bids";
    static final String DEPOSITS_HASH_KEY_TEMPLATE = "auction:%s:deposits";

    private static final long MIN_TTL_SECONDS = 2L;
    private static final long MAX_TTL_SECONDS = 5L;

    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;
    private final Duration ttl;
    private final long failureBackoffMs;
    private final AtomicLong skipRedisUntilEpochMs = new AtomicLong(0L);

    @Autowired
    public RedisAuctionRoomCache(
            @Autowired(required = false) StringRedisTemplate redis,
            @Autowired(required = false) ObjectMapper objectMapper,
            @Value("${nexus.auction.cache.room-ttl-seconds:3}") long ttlSeconds,
            @Value("${nexus.auction.cache.failure-backoff-ms:3000}") long failureBackoffMs
    ) {
        this.redis = redis;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper().findAndRegisterModules();
        long clampedTtl = Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, ttlSeconds));
        this.ttl = Duration.ofSeconds(clampedTtl);
        this.failureBackoffMs = Math.max(0L, failureBackoffMs);
    }

    public Duration getTtl() {
        return ttl;
    }

    @Override
    public Optional<AuctionRoomPublicSnapshot> getPublicSnapshot(UUID auctionId) {
        if (auctionId == null || redis == null || isInFailureBackoff()) {
            return Optional.empty();
        }
        String key = PUBLIC_KEY_TEMPLATE.formatted(auctionId);
        try {
            String json = redis.opsForValue().get(key);
            if (json == null || json.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, AuctionRoomPublicSnapshot.class));
        } catch (Exception ex) {
            handleRedisFailure("getPublicSnapshot(" + auctionId + ")", ex);
            return Optional.empty();
        }
    }

    @Override
    public void putPublicSnapshot(UUID auctionId, AuctionRoomPublicSnapshot snapshot) {
        if (auctionId == null || snapshot == null || redis == null || isInFailureBackoff()) {
            return;
        }
        String key = PUBLIC_KEY_TEMPLATE.formatted(auctionId);
        try {
            String json = objectMapper.writeValueAsString(snapshot);
            redis.opsForValue().set(key, json, ttl);
        } catch (Exception ex) {
            handleRedisFailure("putPublicSnapshot(" + auctionId + ")", ex);
        }
    }

    @Override
    public Optional<AuctionBidsPageSnapshot> getBidsPage(UUID auctionId, String sortKey, int page, int size) {
        if (auctionId == null || redis == null || isInFailureBackoff()) {
            return Optional.empty();
        }
        String key = BIDS_HASH_KEY_TEMPLATE.formatted(auctionId);
        String field = bidsHashField(sortKey, page, size);
        try {
            Object raw = redis.opsForHash().get(key, field);
            if (!(raw instanceof String json) || json.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, AuctionBidsPageSnapshot.class));
        } catch (Exception ex) {
            handleRedisFailure("getBidsPage(" + auctionId + ")", ex);
            return Optional.empty();
        }
    }

    @Override
    public void putBidsPage(UUID auctionId, String sortKey, int page, int size, AuctionBidsPageSnapshot snapshot) {
        if (auctionId == null || snapshot == null || redis == null || isInFailureBackoff()) {
            return;
        }
        String key = BIDS_HASH_KEY_TEMPLATE.formatted(auctionId);
        String field = bidsHashField(sortKey, page, size);
        try {
            String json = objectMapper.writeValueAsString(snapshot);
            redis.opsForHash().put(key, field, json);
            redis.expire(key, ttl);
        } catch (Exception ex) {
            handleRedisFailure("putBidsPage(" + auctionId + ")", ex);
        }
    }

    @Override
    public Optional<String> getDepositStatus(UUID auctionId, UUID viewerId) {
        if (auctionId == null || viewerId == null || redis == null || isInFailureBackoff()) {
            return Optional.empty();
        }
        String key = DEPOSITS_HASH_KEY_TEMPLATE.formatted(auctionId);
        try {
            Object raw = redis.opsForHash().get(key, viewerId.toString());
            if (raw instanceof String status && !status.isBlank()) {
                return Optional.of(status);
            }
            return Optional.empty();
        } catch (Exception ex) {
            handleRedisFailure("getDepositStatus(" + auctionId + ")", ex);
            return Optional.empty();
        }
    }

    @Override
    public void putDepositStatus(UUID auctionId, UUID viewerId, String depositStatus) {
        if (auctionId == null || viewerId == null || depositStatus == null || redis == null || isInFailureBackoff()) {
            return;
        }
        String key = DEPOSITS_HASH_KEY_TEMPLATE.formatted(auctionId);
        try {
            redis.opsForHash().put(key, viewerId.toString(), depositStatus);
            redis.expire(key, ttl);
        } catch (Exception ex) {
            handleRedisFailure("putDepositStatus(" + auctionId + ")", ex);
        }
    }

    @Override
    public void evictDepositStatus(UUID auctionId, UUID viewerId) {
        if (auctionId == null || viewerId == null || redis == null) {
            return;
        }
        runAfterCommitOrNow(() -> {
            try {
                redis.opsForHash().delete(DEPOSITS_HASH_KEY_TEMPLATE.formatted(auctionId), viewerId.toString());
            } catch (Exception ex) {
                handleRedisFailure("evictDepositStatus(" + auctionId + ")", ex);
            }
        });
    }

    @Override
    public void evict(UUID auctionId) {
        if (auctionId == null || redis == null) {
            return;
        }
        runAfterCommitOrNow(() -> {
            try {
                redis.delete(List.of(
                        PUBLIC_KEY_TEMPLATE.formatted(auctionId),
                        BIDS_HASH_KEY_TEMPLATE.formatted(auctionId),
                        DEPOSITS_HASH_KEY_TEMPLATE.formatted(auctionId)
                ));
            } catch (Exception ex) {
                handleRedisFailure("evict(" + auctionId + ")", ex);
            }
        });
    }

    private void runAfterCommitOrNow(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private boolean isInFailureBackoff() {
        long skipUntil = skipRedisUntilEpochMs.get();
        return skipUntil > 0L && System.currentTimeMillis() < skipUntil;
    }

    private void handleRedisFailure(String operation, Exception ex) {
        if (failureBackoffMs > 0L) {
            skipRedisUntilEpochMs.set(System.currentTimeMillis() + failureBackoffMs);
        }
        log.warn("Redis auction room cache unavailable during {} — falling back to PostgreSQL: {}",
                operation, ex.getMessage());
    }

    static String bidsHashField(String sortKey, int page, int size) {
        String normalizedSort = (sortKey != null && !sortKey.isBlank()) ? sortKey.trim().toUpperCase() : "AMOUNT_DESC";
        return normalizedSort + ":" + page + ":" + size;
    }
}
