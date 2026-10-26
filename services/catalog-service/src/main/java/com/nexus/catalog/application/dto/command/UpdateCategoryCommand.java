package com.nexus.catalog.application.dto.command;

import java.util.UUID;

/** Internal application command for updating a Category (F29). */
public record UpdateCategoryCommand(
        UUID categoryId,
        String name,
        boolean nameSpecified
) {
}
