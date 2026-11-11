package com.nexus.catalog.application.port;

import java.util.UUID;

public interface SellerStoreDirectoryService {

    SellerStoreProfile getSellerStore(UUID sellerId);

    record SellerStoreProfile(
            SellerProfile seller,
            StoreProfile store
    ) {
        public record SellerProfile(
                UUID id,
                String name,
                String avatar
        ) {}

        public record StoreProfile(
                UUID id,
                String name,
                Double averageRating,
                Long totalReviews
        ) {}
    }
}

