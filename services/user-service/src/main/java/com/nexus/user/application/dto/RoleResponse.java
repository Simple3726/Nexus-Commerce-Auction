package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record RoleResponse(
        UUID id,
        String name,
        String roleCode,
        String description,
        List<String> permissions,
        long assignedUsersCount
) {}
