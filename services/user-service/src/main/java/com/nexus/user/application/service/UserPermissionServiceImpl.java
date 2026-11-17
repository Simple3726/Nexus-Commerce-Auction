package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.dto.UserPermissionStatusResponse;
import com.nexus.user.application.port.UserPermissionRepository;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserPermission;
import com.nexus.user.domain.model.UserPermissionCode;
import com.nexus.user.domain.model.UserPermissionGrantSource;
import com.nexus.user.domain.model.UserPermissionStatus;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserPermissionServiceImpl implements UserPermissionService {

    /** Canonical root administrator seeded by Flyway V5__seed_admin_nexus2.sql. */
    public static final UUID V5_ROOT_ADMIN_ID = UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c");

    private final UserRepository userRepository;
    private final UserPermissionRepository userPermissionRepository;
    private final AdminAuditLogService adminAuditLogService;

    @EventListener(ApplicationReadyEvent.class)
    public void logBootstrapGovernanceState() {
        try {
            BootstrapStatus status = verifyBootstrapGovernanceState();
            if (status.rootAdminEligible() && status.bootstrapManagePermissionActive()) {
                log.info("D10 bootstrap governance verified for V5 root admin {}", status.rootAdminId());
            } else {
                log.warn("D10 bootstrap governance NOT active (no fallback applied): {}", status.detail());
            }
        } catch (Exception ex) {
            log.warn("Could not inspect D10 bootstrap governance state on startup: {}", ex.getMessage());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public BootstrapStatus verifyBootstrapGovernanceState() {
        User root = userRepository.findById(V5_ROOT_ADMIN_ID).orElse(null);
        if (root == null) {
            return new BootstrapStatus(
                    V5_ROOT_ADMIN_ID,
                    false,
                    false,
                    "V5 root admin does not exist; governance APIs remain fail-closed until controlled bootstrap"
            );
        }
        boolean eligible = isEligibleActiveAdmin(root);
        boolean activeManage = eligible && userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                V5_ROOT_ADMIN_ID,
                UserPermissionCode.USER_PERMISSION_MANAGE,
                UserPermissionStatus.ACTIVE
        );
        String detail = activeManage
                ? "V5 root admin is ACTIVE ADMIN with USER_PERMISSION_MANAGE"
                : "V5 root admin is ineligible or lacks active USER_PERMISSION_MANAGE; no fallback granted";
        return new BootstrapStatus(V5_ROOT_ADMIN_ID, eligible, activeManage, detail);
    }

    @Override
    @Transactional(readOnly = true)
    public UserPermissionStatusResponse getDisputeAssignStatus(UUID callerId, UUID targetUserId) {
        verifyCallerCanManagePermissions(callerId);

        User target = userRepository.findByIdNotDeleted(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        List<UserPermission> history = userPermissionRepository
                .findByUserIdAndPermissionCodeOrderByGrantedAtAscIdAsc(targetUserId, UserPermissionCode.DISPUTE_ASSIGN);

        UserPermission activeGrant = history.stream()
                .filter(UserPermission::isActiveGrant)
                .findFirst()
                .orElse(null);

        boolean effective = activeGrant != null && isEligibleActiveAdmin(target);
        return new UserPermissionStatusResponse(
                target.getId(),
                UserPermissionCode.DISPUTE_ASSIGN.name(),
                target.getRole(),
                target.getStatus(),
                Boolean.TRUE.equals(target.getActive()),
                target.isDeleted(),
                effective,
                activeGrant != null ? toRecordResponse(activeGrant) : null,
                history.stream().map(this::toRecordResponse).toList()
        );
    }

    @Override
    @Transactional
    public UserPermissionRecordResponse grantDisputeAssign(UUID callerId, UUID targetUserId, String reason) {
        User caller = verifyCallerCanManagePermissions(callerId);

        if (Objects.equals(callerId, targetUserId)) {
            throw new BusinessException(UserErrorCode.USR_CANNOT_SELF_GRANT_PERMISSION);
        }

        // Serialize concurrent permission grants/revocations for the target user row.
        User target = userRepository.findByIdWithLock(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if (!isEligibleActiveAdmin(target)) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_INVALID_TARGET);
        }

        if (userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                targetUserId,
                UserPermissionCode.DISPUTE_ASSIGN,
                UserPermissionStatus.ACTIVE
        )) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_ALREADY_ACTIVE);
        }

        Instant now = Instant.now();
        String sanitizedReason = sanitizeReason(reason);

        UserPermission saved;
        try {
            saved = userPermissionRepository.saveAndFlush(UserPermission.builder()
                    .id(UUID.randomUUID())
                    .userId(targetUserId)
                    .permissionCode(UserPermissionCode.DISPUTE_ASSIGN)
                    .status(UserPermissionStatus.ACTIVE)
                    .grantSource(UserPermissionGrantSource.ADMIN_GRANT)
                    .grantedBy(callerId)
                    .grantedAt(now)
                    .grantReason(sanitizedReason)
                    .version(0L)
                    .build());
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_ALREADY_ACTIVE);
        }

        recordAuditStrictly(
                "ADMIN_PERMISSION_GRANTED",
                caller,
                targetUserId,
                saved.getId(),
                UserPermissionCode.DISPUTE_ASSIGN.name(),
                "GRANTED",
                sanitizedReason,
                now
        );

        return toRecordResponse(saved);
    }

    @Override
    @Transactional
    public UserPermissionRecordResponse revokeDisputeAssign(UUID callerId, UUID targetUserId, String reason) {
        User caller = verifyCallerCanManagePermissions(callerId);

        if (targetUserId == null) {
            throw new BusinessException(UserErrorCode.USR_USER_NOT_FOUND);
        }

        userRepository.findByIdWithLock(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        UserPermission activeGrant = userPermissionRepository
                .findByUserIdAndPermissionCodeAndStatus(
                        targetUserId,
                        UserPermissionCode.DISPUTE_ASSIGN,
                        UserPermissionStatus.ACTIVE
                )
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PERMISSION_NOT_FOUND));

        Instant now = Instant.now();
        String sanitizedReason = sanitizeReason(reason);

        activeGrant.setStatus(UserPermissionStatus.REVOKED);
        activeGrant.setRevokedBy(callerId);
        activeGrant.setRevokedAt(now);
        activeGrant.setRevokeReason(sanitizedReason);

        UserPermission saved = userPermissionRepository.saveAndFlush(activeGrant);

        recordAuditStrictly(
                "ADMIN_PERMISSION_REVOKED",
                caller,
                targetUserId,
                saved.getId(),
                UserPermissionCode.DISPUTE_ASSIGN.name(),
                "REVOKED",
                sanitizedReason,
                now
        );

        return toRecordResponse(saved);
    }

    @Override
    @Transactional
    public int revokeAllActivePermissions(UUID actorId, UUID targetUserId, String reason, String triggerAction) {
        if (targetUserId == null) {
            return 0;
        }
        List<UserPermission> activePermissions = userPermissionRepository
                .findByUserIdAndStatus(targetUserId, UserPermissionStatus.ACTIVE);
        if (activePermissions.isEmpty()) {
            return 0;
        }

        UUID effectiveActorId = actorId != null ? actorId : targetUserId;
        User actor = actorId != null ? userRepository.findById(actorId).orElse(null) : null;
        Instant now = Instant.now();
        String sanitizedReason = sanitizeReason(reason != null ? reason : "Revoked due to account ineligibility");
        String resolvedTrigger = (triggerAction != null && !triggerAction.isBlank()) ? triggerAction.trim() : "ACCOUNT_CHANGE";

        for (UserPermission active : activePermissions) {
            active.setStatus(UserPermissionStatus.REVOKED);
            active.setRevokedBy(effectiveActorId);
            active.setRevokedAt(now);
            active.setRevokeReason(sanitizedReason);
            UserPermission saved = userPermissionRepository.saveAndFlush(active);

            recordAuditStrictly(
                    "ADMIN_PERMISSION_REVOKED",
                    actor,
                    effectiveActorId,
                    targetUserId,
                    saved.getId(),
                    saved.getPermissionCode().name(),
                    "REVOKED",
                    sanitizedReason + " [" + resolvedTrigger + "]",
                    now
            );
        }

        return activePermissions.size();
    }

    @Override
    @Transactional(readOnly = true)
    public InternalUserAuthorizationResponse getInternalAuthorizationSnapshot(UUID userId) {
        if (userId == null) {
            throw new BusinessException(UserErrorCode.USR_USER_NOT_FOUND);
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        boolean deleted = user.isDeleted();
        boolean active = Boolean.TRUE.equals(user.getActive()) && !deleted;
        String normalizedStatus = user.getStatus() != null ? user.getStatus().trim().toUpperCase() : "UNKNOWN";
        if (deleted) {
            normalizedStatus = "DELETED";
        }
        boolean eligibleAdmin = isEligibleActiveAdmin(user);

        List<String> effectivePermissions = eligibleAdmin
                ? userPermissionRepository.findByUserIdAndStatus(userId, UserPermissionStatus.ACTIVE).stream()
                        .filter(UserPermission::isActiveGrant)
                        .map(p -> p.getPermissionCode().name())
                        .distinct()
                        .sorted()
                        .toList()
                : List.of();

        return new InternalUserAuthorizationResponse(
                user.getId(),
                user.getRole() != null ? user.getRole().trim().toUpperCase() : "UNKNOWN",
                normalizedStatus,
                active,
                deleted,
                eligibleAdmin,
                effectivePermissions,
                Instant.now()
        );
    }

    private User verifyCallerCanManagePermissions(UUID callerId) {
        if (callerId == null) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN);
        }
        User caller = userRepository.findById(callerId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN));

        if (!isEligibleActiveAdmin(caller)) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN);
        }

        boolean hasManage = userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                callerId,
                UserPermissionCode.USER_PERMISSION_MANAGE,
                UserPermissionStatus.ACTIVE
        );
        if (!hasManage) {
            throw new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN);
        }
        return caller;
    }

    public static boolean isEligibleActiveAdmin(User user) {
        if (user == null || user.isDeleted()) {
            return false;
        }
        return "ADMIN".equalsIgnoreCase(user.getRole())
                && Boolean.TRUE.equals(user.getActive())
                && "ACTIVE".equalsIgnoreCase(user.getStatus());
    }

    private void recordAuditStrictly(
            String action,
            User actor,
            UUID targetUserId,
            UUID permissionId,
            String permissionCode,
            String event,
            String reason,
            Instant occurredAt
    ) {
        recordAuditStrictly(
                action,
                actor,
                actor != null ? actor.getId() : null,
                targetUserId,
                permissionId,
                permissionCode,
                event,
                reason,
                occurredAt
        );
    }

    private void recordAuditStrictly(
            String action,
            User actor,
            UUID fallbackActorId,
            UUID targetUserId,
            UUID permissionId,
            String permissionCode,
            String event,
            String reason,
            Instant occurredAt
    ) {
        String actorIdStr = fallbackActorId != null ? fallbackActorId.toString() : "SYSTEM";
        String actorName = (actor != null && actor.getFullName() != null && !actor.getFullName().isBlank())
                ? actor.getFullName()
                : "System Administrator";
        String actorRole = (actor != null && actor.getRole() != null && !actor.getRole().isBlank())
                ? actor.getRole().trim().toUpperCase()
                : "ADMIN";
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("permissionId", permissionId != null ? permissionId.toString() : "");
        payload.put("permissionCode", permissionCode);
        payload.put("event", event);
        payload.put("actorId", actorIdStr);
        payload.put("targetUserId", targetUserId.toString());
        payload.put("occurredAt", occurredAt.toString());
        if (reason != null) {
            payload.put("reason", reason);
        }
        if (traceId != null && !traceId.isBlank()) {
            payload.put("traceId", traceId);
        }

        // Intentionally propagate any audit failure so @Transactional rolls back the permission mutation.
        adminAuditLogService.recordAudit(
                action,
                "auth",
                actorIdStr,
                actorName,
                actorRole,
                "127.0.0.1",
                "USER_PERMISSION",
                targetUserId.toString(),
                payload
        );
    }

    private String sanitizeReason(String reason) {
        if (reason == null || reason.isBlank()) {
            return null;
        }
        String trimmed = reason.trim();
        return trimmed.length() <= 255 ? trimmed : trimmed.substring(0, 255);
    }

    private UserPermissionRecordResponse toRecordResponse(UserPermission p) {
        return new UserPermissionRecordResponse(
                p.getId(),
                p.getUserId(),
                p.getPermissionCode().name(),
                p.getStatus().name(),
                p.getGrantSource().name(),
                p.getGrantedBy(),
                p.getGrantedAt(),
                p.getGrantReason(),
                p.getRevokedBy(),
                p.getRevokedAt(),
                p.getRevokeReason(),
                p.getVersion()
        );
    }
}
