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
}
