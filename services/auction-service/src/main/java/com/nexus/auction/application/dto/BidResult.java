package com.nexus.auction.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BidResult(UUID bidId, UUID auctionId, BigDecimal amount, BigDecimal currentPrice, Instant placedAt) {}
