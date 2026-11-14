package com.nexus.catalog.application.dto.command;

import java.util.UUID;

/**
 * Internal command for a STORE Category. {@code targetSellerId} is considered
 * only for an ADMIN; a SELLER owner is always derived from the actor.
 */
public record CreateStoreCategoryCommand(
        String name,
        UUID parentId,
        UUID globalCategoryId,
        UUID targetSellerId,
        String requestReason,
        String description
) {
    public CreateStoreCategoryCommand(
            String name,
            UUID parentId,
            UUID globalCategoryId,
            UUID targetSellerId,
            String requestReason
    ) {
        this(name, parentId, globalCategoryId, targetSellerId, requestReason, null);
    }

    public CreateStoreCategoryCommand(
            String name,
            UUID parentId,
            UUID globalCategoryId,
            UUID targetSellerId
    ) {
        this(name, parentId, globalCategoryId, targetSellerId, null, null);
    }
}
