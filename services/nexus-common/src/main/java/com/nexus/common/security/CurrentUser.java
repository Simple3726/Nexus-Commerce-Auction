package com.nexus.common.security;

import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

/** Helper đọc user từ JWT do User Service phát hành (claim sub = userId). */
public final class CurrentUser {
    private CurrentUser() {}

    public static UUID id(Authentication auth) {
        return UUID.fromString(((Jwt) auth.getPrincipal()).getSubject());
    }

    public static String role(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return jwt.getClaimAsString("role");
        }
        return null;
    }

    public static boolean isAdmin(Authentication auth) {
        String role = role(auth);
        return role != null && "ADMIN".equalsIgnoreCase(role.trim());
    }

    public static boolean isSeller(Authentication auth) {
        String role = role(auth);
        return role != null && "SELLER".equalsIgnoreCase(role.trim());
    }

    public static boolean isBuyer(Authentication auth) {
        String role = role(auth);
        return role != null && "BUYER".equalsIgnoreCase(role.trim());
    }

    public static boolean canBuy(Authentication auth) {
        String role = role(auth);
        return role != null && ("BUYER".equalsIgnoreCase(role.trim()) || "SELLER".equalsIgnoreCase(role.trim()));
    }
}
