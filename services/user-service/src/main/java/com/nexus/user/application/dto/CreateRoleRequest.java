package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;

import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateRoleRequest(
        @NotBlank(message = "Role name must not be blank")
        String name,

        @NotBlank(message = "Role code must not be blank")
        String roleCode,

        String description,

        List<String> privileges
) {}
