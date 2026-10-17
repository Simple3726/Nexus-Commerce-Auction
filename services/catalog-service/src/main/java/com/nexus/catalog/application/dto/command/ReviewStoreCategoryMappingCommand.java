package com.nexus.catalog.application.dto.command;

import com.nexus.catalog.domain.model.MappingReviewDecision;
import java.util.UUID;

/** Internal ADMIN command to review one pending STORE-to-GLOBAL mapping. */
public record ReviewStoreCategoryMappingCommand(
        UUID storeCategoryId,
        MappingReviewDecision decision,
        String reason
) {
}
