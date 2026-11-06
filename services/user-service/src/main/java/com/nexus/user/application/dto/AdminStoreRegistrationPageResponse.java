package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminStoreRegistrationPageResponse(
        List<AdminStoreRegistrationSummaryDto> items,
        long totalItems,
        int totalPages,
        int currentPage,
        long pendingCount,
        long approvedCount,
        long rejectedCount
) {}

