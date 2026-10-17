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
        UUID targetSellerId
) {
}
