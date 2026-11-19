package com.nexus.commerce.application.port.out;

import java.util.UUID;

public record CatalogCategorySnapshot(
        UUID categoryId,
        String categoryName
) {
}
