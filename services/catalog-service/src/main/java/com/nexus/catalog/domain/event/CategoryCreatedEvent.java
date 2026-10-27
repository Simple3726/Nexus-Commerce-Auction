package com.nexus.catalog.domain.event;

import java.time.Instant;
import java.util.UUID;

public record CategoryCreatedEvent(
        UUID categoryId,
        String name,
        UUID parentId,
        int level,
        String scope,
        String status,
        UUID createdBy,
        Instant createdAt
) {}
