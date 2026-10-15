package com.nexus.user.application.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

/**
 * Request payload tiện ích cho riêng Google OAuth2 ID Token.
 */
@Schema(description = "Request body for Google OAuth2 login")
public record GoogleLoginRequest(

        @NotBlank(message = "ID token must not be blank")
        @Schema(description = "Google ID token (JWT)", example = "eyJhbGciOiJSUzI1NiIs...")
        String idToken
) {}
