package com.nexus.catalog.domain.event;

import java.time.Instant;
import java.util.UUID;

public record CategoryDeletedEvent(
        UUID categoryId,
        String name,
        String scope,
        String status,
        Instant deletedAt,
        UUID deletedBy
) {}
