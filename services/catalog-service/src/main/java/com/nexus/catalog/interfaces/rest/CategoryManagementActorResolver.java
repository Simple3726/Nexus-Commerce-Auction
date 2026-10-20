package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Converts a framework-authenticated JWT principal into the trusted actor
 * consumed by Category-management application services.
 */
@Component
public class CategoryManagementActorResolver {

    public CategoryManagementActor resolve(Jwt jwt) {
        if (jwt == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_CATEGORY_ACCESS);
        }
        UUID userId = userId(jwt);
        CatalogActorRole role = role(jwt);
        return new CategoryManagementActor(userId, role, jwt.getTokenValue());
    }

    private UUID userId(Jwt jwt) {
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_CATEGORY_ACCESS,
                    "JWT subject must be a UUID");
        }
    }

    private CatalogActorRole role(Jwt jwt) {
        String role = jwt.getClaimAsString("role");
        try {
            return CatalogActorRole.valueOf(role == null ? "" : role.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "JWT role is not authorized for Category management");
        }
    }
}
