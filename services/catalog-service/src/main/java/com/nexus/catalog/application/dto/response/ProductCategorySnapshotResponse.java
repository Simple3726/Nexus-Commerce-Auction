package com.nexus.catalog.application.dto.response;

import java.util.UUID;

public record ProductCategorySnapshotResponse(
        UUID productId,
        UUID categoryId,
        String categoryName
) {
}
