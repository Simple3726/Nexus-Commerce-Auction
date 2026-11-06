package com.nexus.user.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record WalletTopupCompleted(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID paymentId,
        UUID walletId,
        UUID userId,
        String walletType,
        BigDecimal amount,
        String txnRef,
        String providerPaymentRef
) {}

