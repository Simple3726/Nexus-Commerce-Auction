package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.AuditLogResponse;
import com.nexus.user.application.dto.EventLogResponse;
import com.nexus.user.application.service.AdminAuditLogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Audit & Event Logs", description = "Immutable Admin Audit Logs & Distributed Event Logs APIs")
public class AdminAuditLogController {

    private final AdminAuditLogService auditLogService;

    @GetMapping("/audit-logs")
    @Operation(summary = "Get immutable admin audit logs", description = "Retrieve cryptographically hashed SHA-256 administrative audit logs")
    public ApiResponse<List<AuditLogResponse>> getAuditLogs(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "100") int limit
    ) {
        List<AuditLogResponse> logs = auditLogService.getAuditLogs(category, action, actor, keyword, limit);
        return ApiResponse.ok(logs, traceId());
    }

    @PostMapping("/audit-logs")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Append immutable admin audit log", description = "Record a new immutable SHA-256 signed audit entry")
    public ApiResponse<AuditLogResponse> createAuditLog(
            Authentication auth,
            HttpServletRequest servletRequest,
            @RequestBody Map<String, Object> body
    ) {
        UUID adminId = auth != null ? CurrentUser.id(auth) : null;
        String action = String.valueOf(body.getOrDefault("action", "ADMIN_MANUAL_AUDIT"));
        String category = String.valueOf(body.getOrDefault("category", "auth"));
        String actorName = body.get("actorName") != null
                ? String.valueOf(body.get("actorName"))
                : "";
        String targetType = body.get("targetType") != null ? String.valueOf(body.get("targetType")) : "SYSTEM";
        String targetId = body.get("targetId") != null ? String.valueOf(body.get("targetId")) : null;
        String clientIp = com.nexus.user.application.service.AdminAuditLogServiceImpl.resolveEffectiveClientIp(
                servletRequest != null ? servletRequest.getRemoteAddr() : null
        );

        AuditLogResponse created = auditLogService.recordAudit(
                action,
                category,
                adminId != null ? adminId.toString() : "SYS-000",
                actorName,
                "ADMIN",
                clientIp,
                targetType,
                targetId,
                body.getOrDefault("payload", body)
        );
        return ApiResponse.ok("Audit log appended successfully", created, traceId());
    }

    @GetMapping("/event-logs")
    @Operation(summary = "Get distributed system event logs", description = "Retrieve platform event logs from transactional outbox and system telemetry")
    public ApiResponse<List<EventLogResponse>> getEventLogs(
            @RequestParam(required = false) String service,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "100") int limit
    ) {
        List<EventLogResponse> events = auditLogService.getEventLogs(service, severity, action, keyword, limit);
        return ApiResponse.ok(events, traceId());
    }

    private String traceId() {
        String id = MDC.get(TraceIdFilter.MDC_KEY);
        return id != null ? id : UUID.randomUUID().toString();
    }
}
