package com.nexus.catalog.application.dto.command;

import java.util.UUID;

/** Seller request to move one rejected STORE-to-GLOBAL mapping back to pending review. */
public record ResubmitStoreCategoryMappingCommand(
        UUID storeCategoryId,
        UUID globalCategoryId,
        String reason
) {
}
