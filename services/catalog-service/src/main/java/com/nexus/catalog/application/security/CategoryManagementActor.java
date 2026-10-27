package com.nexus.catalog.application.security;

import com.nexus.catalog.domain.model.CatalogActorRole;
import java.util.UUID;

/**
 * Trusted identity supplied by a future authenticated REST adapter, never by a
 * category request payload.
 */
public record CategoryManagementActor(
        UUID userId,
        CatalogActorRole role,
        String accessToken
) {
}
