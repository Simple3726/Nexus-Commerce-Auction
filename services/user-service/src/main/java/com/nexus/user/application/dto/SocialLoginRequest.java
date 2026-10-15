package com.nexus.user.application.dto;

import com.nexus.user.domain.model.AuthProvider;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload cho đăng nhập bằng bên thứ 3 (OAuth2 / Social Login).
 */
@Schema(description = "Request body for social OAuth2 login")
public record SocialLoginRequest(

        @NotNull(message = "Provider must not be null")
        @Schema(description = "OAuth2 identity provider", example = "GOOGLE")
        AuthProvider provider,

        @NotBlank(message = "Token must not be blank")
        @Schema(description = "OAuth2 ID token or credential token", example = "eyJhbGciOiJSUzI1NiIs...")
        String token
) {}
