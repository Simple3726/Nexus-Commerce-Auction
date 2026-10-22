package com.nexus.catalog.domain.event;

import java.util.UUID;

public record SubtreeNodeUpdate(
        UUID categoryId,
        int oldLevel,
        int newLevel
) {}
