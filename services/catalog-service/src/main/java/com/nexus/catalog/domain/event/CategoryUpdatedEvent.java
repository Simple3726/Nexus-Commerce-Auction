package com.nexus.catalog.domain.event;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CategoryUpdatedEvent(
        UUID categoryId,
        String name,
        String scope,
        UUID oldParentId,
        UUID newParentId,
        int oldLevel,
        int newLevel,
        boolean isMoved,
        List<SubtreeNodeUpdate> affectedSubtree,
        UUID updatedBy,
        Instant updatedAt
) {}
