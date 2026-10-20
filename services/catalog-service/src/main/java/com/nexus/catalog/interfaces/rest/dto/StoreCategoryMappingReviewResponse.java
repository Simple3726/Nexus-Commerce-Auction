package com.nexus.catalog.interfaces.rest.dto;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.util.UUID;

/** Terminal mapping state returned after a successful ADMIN review. */
public record StoreCategoryMappingReviewResponse(
        UUID storeCategoryId,
        UUID globalCategoryId,
        StoreCategoryGlobalMappingStatus status
) {
}
