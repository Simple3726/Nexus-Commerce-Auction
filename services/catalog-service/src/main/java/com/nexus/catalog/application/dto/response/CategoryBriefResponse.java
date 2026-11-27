package com.nexus.catalog.application.dto.response;

import java.util.UUID;

public record CategoryBriefResponse(
    UUID id,
    String name,
    String slug
) {
    public CategoryBriefResponse(UUID id, String name) {
        this(id, name, null);
    }
}
