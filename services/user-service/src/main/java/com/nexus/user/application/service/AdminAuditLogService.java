package com.nexus.user.application.service;

import com.nexus.user.application.dto.AuditLogResponse;
import com.nexus.user.application.dto.EventLogResponse;
import com.nexus.user.application.dto.UserActivityLogDto;
import com.nexus.user.application.dto.UserComplianceSummaryResponse;

import java.util.List;
import java.util.UUID;

public interface AdminAuditLogService {

    List<AuditLogResponse> getAuditLogs(String category, String action, String actor, String keyword, int limit);

    List<EventLogResponse> getEventLogs(String service, String severity, String action, String keyword, int limit);

    AuditLogResponse recordAudit(
            String action,
            String category,
            String actorId,
            String actorName,
            String actorRole,
            String ipAddress,
            String targetType,
            String targetId,
            Object payload
    );

    List<UserActivityLogDto> getUserActivityTrail(UUID userId);

    UserComplianceSummaryResponse getUserComplianceSummary(UUID userId);

    void recordUserActivity(
            UUID userId,
            String action,
            String subText,
            String telemetry,
            String environment,
            String icon,
            boolean iconPrimary
    );

    void recordUserCompliance(
            UUID userId,
            String incident,
            String classification,
            String outcome,
            String auditor,
            String icon,
            boolean isPrimary,
            String referenceId
    );
}
