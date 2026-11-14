package com.nexus.user.application.dto;

import java.util.List;
import java.util.UUID;

public record UserComplianceSummaryResponse(
        UUID userId,
        String kycDataIntegrity,
        String multiAccountGraph,
        String fraudAiAnomaly,
        String standingBadge,
        int trustScore,
        List<UserComplianceLogDto> items,
        List<UserComplianceLogDto> complianceLogs
) {}
