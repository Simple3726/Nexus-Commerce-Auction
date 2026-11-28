package com.nexus.catalog.interfaces.rest.support;

import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Collection;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Resolves the trusted authenticated actor ({@code userId} and {@code role}) exclusively
 * from the verified Spring Security {@link Jwt} principal. Never trusts client-supplied headers
 * or payload identity fields, and never exposes raw access token values.
 */
@Component
public class CatalogActorResolver {

    public record AuthenticatedCatalogActor(UUID userId, CatalogActorRole role) {
        public boolean isSellerOrAdmin() {
            return role == CatalogActorRole.SELLER || role == CatalogActorRole.ADMIN;
        }
    }

    public AuthenticatedCatalogActor resolve(Authentication authentication) {
        if (authentication instanceof JwtAuthenticationToken token && authentication.isAuthenticated()) {
            return resolve(token.getToken());
        }
        throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
    }

    public AuthenticatedCatalogActor resolve(Jwt jwt) {
        if (jwt == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
        }
        UUID userId = extractUserId(jwt);
        CatalogActorRole role = extractRole(jwt);
        return new AuthenticatedCatalogActor(userId, role);
    }

    public AuthenticatedCatalogActor resolveSellerOrAdmin(Authentication authentication) {
        AuthenticatedCatalogActor actor = resolve(authentication);
        if (!actor.isSellerOrAdmin()) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }
        return actor;
    }

    private UUID extractUserId(Jwt jwt) {
        String subject = jwt.getSubject();
        if (subject == null || subject.isBlank()) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS,
                    "JWT subject must be a UUID");
        }
        try {
            return UUID.fromString(subject.trim());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS,
                    "JWT subject must be a UUID");
        }
    }

    private CatalogActorRole extractRole(Jwt jwt) {
        String rawRole = jwt.getClaimAsString("role");
        if (rawRole != null && !rawRole.isBlank()) {
            return parseRole(rawRole);
        }
        Object rolesClaim = jwt.getClaims().get("roles");
        if (rolesClaim instanceof Collection<?> roles && roles.size() == 1) {
            Object single = roles.iterator().next();
            if (single != null) {
                return parseRole(single.toString());
            }
        }
        throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS,
                "JWT role claim is missing or invalid");
    }

    private CatalogActorRole parseRole(String rawRole) {
        String normalized = rawRole.trim().toUpperCase(Locale.ROOT);
        if (normalized.startsWith("ROLE_")) {
            normalized = normalized.substring("ROLE_".length());
        }
        try {
            return CatalogActorRole.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS,
                    "JWT role is not recognized");
        }
    }
}
