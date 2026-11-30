package com.nexus.user.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record AdminAuctionWalletEntry(
        UUID id, UUID userId, String referenceId, String holdReferenceId, String type,
        BigDecimal amount, BigDecimal holdBefore, BigDecimal holdAfter, String status, Instant createdAt
) {}
