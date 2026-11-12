package com.nexus.user.application.dto;

public record UserComplianceLogDto(
        String id,
        String incident,
        String classification,
        String timestamp,
        String outcome,
        String auditor,
        String icon,
        boolean isPrimary,
        String referenceId
) {}
