package com.nexus.auction.infrastructure.cache;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionBidsPageSnapshot;
import com.nexus.auction.application.dto.AuctionRoomPublicSnapshot;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

@ExtendWith(MockitoExtension.class)
class RedisAuctionRoomCacheTest {

    @Mock
    private StringRedisTemplate redisTemplate;

    @Mock
    private ValueOperations<String, String> valueOps;

    @Mock
    private HashOperations<String, Object, Object> hashOps;

    private ObjectMapper objectMapper;
    private RedisAuctionRoomCache cache;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOps);
        lenient().when(redisTemplate.opsForHash()).thenReturn(hashOps);
        cache = new RedisAuctionRoomCache(redisTemplate, objectMapper, 3L, 0L);
    }

    @Test
    @DisplayName("Should clamp TTL to 2-5 seconds range and round-trip public snapshot through Redis")
    void putAndGetPublicSnapshot_roundTripsWithShortTtl() {
        assertThat(new RedisAuctionRoomCache(redisTemplate, objectMapper, 1L, 0L).getTtl()).isEqualTo(Duration.ofSeconds(2));
        assertThat(new RedisAuctionRoomCache(redisTemplate, objectMapper, 10L, 0L).getTtl()).isEqualTo(Duration.ofSeconds(5));
        assertThat(cache.getTtl()).isEqualTo(Duration.ofSeconds(3));

        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-25T10:00:00Z");
        Auction auction = createAuction(auctionId, bidderId, now);
        Bid bid = new Bid(UUID.randomUUID(), auctionId, bidderId, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "B***R #1234", now);
        AuctionRoomPublicSnapshot snapshot = AuctionRoomPublicSnapshot.fromDomain(auction, List.of(bid), 1);

        cache.putPublicSnapshot(auctionId, snapshot);

        ArgumentCaptor<String> jsonCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(eq("auction:" + auctionId + ":public"), jsonCaptor.capture(), eq(Duration.ofSeconds(3)));

        when(valueOps.get("auction:" + auctionId + ":public")).thenReturn(jsonCaptor.getValue());

        Optional<AuctionRoomPublicSnapshot> restored = cache.getPublicSnapshot(auctionId);
        assertThat(restored).isPresent();
        assertThat(restored.get().id()).isEqualTo(auctionId);
        assertThat(restored.get().currentPrice()).isEqualByComparingTo("1200000");
        assertThat(restored.get().recentBids()).hasSize(1);
        assertThat(restored.get().recentBids().get(0).bidderId()).isEqualTo(bidderId);
    }

    @Test
    @DisplayName("Should cache and restore public bids page hash with TTL")
    void putAndGetBidsPage_roundTripsThroughRedisHash() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-25T10:00:00Z");
        Auction auction = createAuction(auctionId, bidderId, now);
        Bid bid = new Bid(UUID.randomUUID(), auctionId, bidderId, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "B***R #1234", now);
        AuctionBidsPageSnapshot snapshot = AuctionBidsPageSnapshot.fromDomain(
                auction, new PageImpl<>(List.of(bid), PageRequest.of(0, 20), 1)
        );

        cache.putBidsPage(auctionId, "AMOUNT_DESC", 0, 20, snapshot);

        ArgumentCaptor<String> jsonCaptor = ArgumentCaptor.forClass(String.class);
        verify(hashOps).put(eq("auction:" + auctionId + ":bids"), eq("AMOUNT_DESC:0:20"), jsonCaptor.capture());
        verify(redisTemplate).expire("auction:" + auctionId + ":bids", Duration.ofSeconds(3));

        when(hashOps.get("auction:" + auctionId + ":bids", "AMOUNT_DESC:0:20")).thenReturn(jsonCaptor.getValue());

        Optional<AuctionBidsPageSnapshot> restored = cache.getBidsPage(auctionId, "AMOUNT_DESC", 0, 20);
        assertThat(restored).isPresent();
        assertThat(restored.get().totalElements()).isEqualTo(1L);
        assertThat(restored.get().items()).hasSize(1);
    }

    @Test
    @DisplayName("Should evict public snapshot, bids hash, and deposits hash atomically")
    void evict_deletesAllAuctionRoomKeys() {
        UUID auctionId = UUID.randomUUID();

        cache.evict(auctionId);

        verify(redisTemplate).delete(List.of(
                "auction:" + auctionId + ":public",
                "auction:" + auctionId + ":bids",
                "auction:" + auctionId + ":deposits"
        ));
    }

    @Test
    @DisplayName("Should swallow Redis connection failures safely and engage short backoff window")
    void redisUnavailable_returnsEmptyAndSkipsImmediateRetriesDuringBackoff() {
        RedisAuctionRoomCache backoffCache = new RedisAuctionRoomCache(redisTemplate, objectMapper, 3L, 5000L);
        UUID auctionId = UUID.randomUUID();
        when(valueOps.get("auction:" + auctionId + ":public"))
                .thenThrow(new RedisConnectionFailureException("Connection refused"));

        assertThat(backoffCache.getPublicSnapshot(auctionId)).isEmpty();
        // Second call within backoff window should not even attempt Redis I/O
        assertThat(backoffCache.getPublicSnapshot(auctionId)).isEmpty();
        verify(valueOps).get("auction:" + auctionId + ":public");
    }

    @Test
    @DisplayName("RedisHighestBidCache should swallow Redis failures so placeBid does not crash")
    void highestBidCache_whenRedisDown_doesNotThrow() {
        RedisHighestBidCache highestBidCache = new RedisHighestBidCache(redisTemplate);
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        doThrow(new RedisConnectionFailureException("Redis down"))
                .when(valueOps).set(any(), any(), any(Duration.class));

        assertThatCode(() -> highestBidCache.put(auctionId, new BigDecimal("500000"), bidderId))
                .doesNotThrowAnyException();
        verify(redisTemplate, never()).delete(any(String.class));
    }

    private Auction createAuction(UUID auctionId, UUID highestBidderId, Instant now) {
        return new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Rolex Submariner",
                "https://cdn.nexus.test/rolex.jpg",
                new BigDecimal("1000000"),
                new BigDecimal("50000"),
                VisibilityType.PUBLIC,
                new BigDecimal("1200000"),
                highestBidderId,
                1,
                now.minusSeconds(3600),
                now.plusSeconds(3600),
                now.plusSeconds(3600),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                null, 0, now.minusSeconds(7200), now,
                List.of()
        );
    }
}
