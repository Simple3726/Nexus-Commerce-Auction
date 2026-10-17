package com.nexus.catalog.application.dto.command;

import java.util.UUID;

/** Internal command for an ADMIN-created GLOBAL Category. */
public record CreateGlobalCategoryCommand(
        String name,
        UUID parentId
) {
}
