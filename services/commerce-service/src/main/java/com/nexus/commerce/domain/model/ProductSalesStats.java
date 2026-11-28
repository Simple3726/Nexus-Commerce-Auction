package com.nexus.commerce.domain.model;

import java.util.UUID;

public record ProductSalesStats(
        UUID productId,
        long buyerCount,
        long soldQuantity
) {}
