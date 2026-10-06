package com.nexus.auction.application.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record PlaceBidCommand(UUID auctionId, UUID bidderId, BigDecimal amount, String idempotencyKey) {}
