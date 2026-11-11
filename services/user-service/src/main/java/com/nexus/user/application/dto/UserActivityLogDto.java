package com.nexus.user.application.dto;

import java.time.Instant;

public record UserActivityLogDto(
        String id,
        String action,
        String subText,
        String telemetry,
        String environment,
        String loggedTime,
        String icon,
        boolean iconPrimary,
        Instant createdAt
) {}
