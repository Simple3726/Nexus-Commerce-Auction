package com.nexus.user.application.dto;

public record CheckSlugResponse(
        String slug,
        boolean available
) {}

