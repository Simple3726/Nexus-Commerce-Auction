package com.nexus.catalog.interfaces.rest.dto;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.util.UUID;

public record SellerCreateCategoryResponse(
        UUID storeCategoryId,
        UUID mappingRequestId,
        UUID globalCategoryId,
        String name,
        StoreCategoryGlobalMappingStatus mappingStatus
) {
}
