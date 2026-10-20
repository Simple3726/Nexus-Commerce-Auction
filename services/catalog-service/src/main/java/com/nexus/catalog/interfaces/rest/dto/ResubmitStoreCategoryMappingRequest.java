package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/** Public request for a Seller to resubmit a rejected STORE Category mapping. */
public record ResubmitStoreCategoryMappingRequest(
        @NotNull UUID globalCategoryId,
        @NotBlank String reason
) {
}
