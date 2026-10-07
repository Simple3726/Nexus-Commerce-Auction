package com.nexus.user.auth.dto;

public record TokenResponse(

        String accessToken,

        String refreshToken,

        long expiresIn
) {}
