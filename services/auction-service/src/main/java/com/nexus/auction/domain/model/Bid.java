package com.nexus.auction.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record Bid(UUID id, UUID auctionId, UUID bidderId, BigDecimal amount, String idempotencyKey, Instant placedAt) {}
