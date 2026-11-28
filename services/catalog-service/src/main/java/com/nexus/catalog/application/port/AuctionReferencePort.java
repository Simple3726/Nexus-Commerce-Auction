package com.nexus.catalog.application.port;

import java.util.UUID;

/**
 * Port checking logical foreign-key references from {@code auction-service}
 * before soft-deleting products or SKU variants in {@code catalog-service}.
 */
public interface AuctionReferencePort {

    AuctionReferenceStatus checkProductReferences(UUID productId);

    AuctionReferenceStatus checkSkuReferences(UUID skuId);

    record AuctionReferenceStatus(
            boolean hasAnyAuction,
            boolean hasOpenAuction,
            long totalAuctionCount,
            long openAuctionCount
    ) {}
}
