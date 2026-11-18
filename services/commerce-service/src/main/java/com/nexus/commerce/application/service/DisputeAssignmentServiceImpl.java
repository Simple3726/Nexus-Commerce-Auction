package com.nexus.commerce.application.service;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentAuditLogJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentAuditLogJpaRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentJpaRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class DisputeAssignmentServiceImpl implements DisputeAssignmentService {

    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_REVOKED = "REVOKED";

    private final DisputeJpaRepository disputeRepository;
    private final DisputeAssignmentJpaRepository assignmentRepository;
    private final DisputeAssignmentAuditLogJpaRepository auditLogRepository;
    private final DisputeService disputeService;

    public DisputeAssignmentServiceImpl(
            DisputeJpaRepository disputeRepository,
            DisputeAssignmentJpaRepository assignmentRepository,
            DisputeAssignmentAuditLogJpaRepository auditLogRepository,
            DisputeService disputeService
    ) {
        this.disputeRepository = disputeRepository;
        this.assignmentRepository = assignmentRepository;
        this.auditLogRepository = auditLogRepository;
        this.disputeService = disputeService;
    }

    @Override
    @Transactional
    public AssignmentView assignAdmin(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID targetAdminId,
            boolean targetIsVerifiedActiveAdmin,
            String assignmentRole,
            String reason
    ) {
        if (actorId == null || !callerHasVerifiedAssignmentAuthority) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }
        if (targetAdminId == null || !targetIsVerifiedActiveAdmin) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_INVALID_TARGET);
        }
        if (actorId.equals(targetAdminId)) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED);
        }

        String sanitizedIdentifier = sanitizeDisputeIdentifier(disputeIdentifier);
        String normalizedRole = normalizeAssignmentRole(assignmentRole);
        UUID canonicalDisputeId = disputeService.getInternalDisputeSnapshot(sanitizedIdentifier).disputeId();

        // Serialize concurrent assignment/revocation operations on the same dispute row.
        DisputeJpaEntity lockedDispute = disputeRepository.findByIdForUpdate(canonicalDisputeId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_DISPUTE_NOT_FOUND));

        if (assignmentRepository.findByDisputeIdAndAdminIdAndStatus(lockedDispute.getDisputeId(), targetAdminId, STATUS_ACTIVE).isPresent()) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_ALREADY_ACTIVE);
        }

        long activeCount = assignmentRepository.countByDisputeIdAndStatus(lockedDispute.getDisputeId(), STATUS_ACTIVE);
        if (activeCount >= MAX_ACTIVE_ADMINS_PER_DISPUTE) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_LIMIT_EXCEEDED);
        }

        boolean hadHistory = assignmentRepository.existsByDisputeId(lockedDispute.getDisputeId());
        Instant now = Instant.now();

        DisputeAssignmentJpaEntity saved = assignmentRepository.saveAndFlush(
                DisputeAssignmentJpaEntity.builder()
                        .assignmentId(UUID.randomUUID())
                        .disputeId(lockedDispute.getDisputeId())
                        .adminId(targetAdminId)
                        .assignmentRole(normalizedRole)
                        .status(STATUS_ACTIVE)
                        .assignedBy(actorId)
                        .assignedAt(now)
                        .build()
        );

        auditLogRepository.saveAndFlush(DisputeAssignmentAuditLogJpaEntity.builder()
                .auditId(UUID.randomUUID())
                .assignmentId(saved.getAssignmentId())
                .disputeId(saved.getDisputeId())
                .adminId(targetAdminId)
                .action(hadHistory ? "REASSIGNED" : "ASSIGNED")
                .actorId(actorId)
                .reason(sanitizeReason(reason))
                .traceId(MDC.get(TraceIdFilter.MDC_KEY))
                .occurredAt(now)
                .build());

        return toView(saved);
    }

    @Override
    @Transactional
    public AssignmentView revokeAssignment(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID targetAdminId,
            String reason
    ) {
        if (actorId == null || !callerHasVerifiedAssignmentAuthority) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }
        if (targetAdminId == null) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_NOT_FOUND);
        }

        String sanitizedIdentifier = sanitizeDisputeIdentifier(disputeIdentifier);
        UUID canonicalDisputeId = disputeService.getInternalDisputeSnapshot(sanitizedIdentifier).disputeId();
        DisputeJpaEntity lockedDispute = disputeRepository.findByIdForUpdate(canonicalDisputeId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_DISPUTE_NOT_FOUND));

        DisputeAssignmentJpaEntity active = assignmentRepository
                .findByDisputeIdAndAdminIdAndStatus(lockedDispute.getDisputeId(), targetAdminId, STATUS_ACTIVE)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_NOT_FOUND));

        return performRevoke(active, actorId, reason);
    }

    @Override
    @Transactional
    public AssignmentView revokeAssignmentById(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID assignmentId,
            String reason
    ) {
        if (actorId == null || !callerHasVerifiedAssignmentAuthority) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }
        if (assignmentId == null) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_NOT_FOUND);
        }

        String sanitizedIdentifier = sanitizeDisputeIdentifier(disputeIdentifier);
        UUID canonicalDisputeId = disputeService.getInternalDisputeSnapshot(sanitizedIdentifier).disputeId();
        DisputeJpaEntity lockedDispute = disputeRepository.findByIdForUpdate(canonicalDisputeId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_DISPUTE_NOT_FOUND));

        DisputeAssignmentJpaEntity active = assignmentRepository
                .findByAssignmentIdAndDisputeIdAndStatus(assignmentId, lockedDispute.getDisputeId(), STATUS_ACTIVE)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_NOT_FOUND));

        return performRevoke(active, actorId, reason);
    }

    private AssignmentView performRevoke(DisputeAssignmentJpaEntity active, UUID actorId, String reason) {
        Instant now = Instant.now();
        String sanitizedReason = sanitizeReason(reason);
        active.setStatus(STATUS_REVOKED);
        active.setRevokedBy(actorId);
        active.setRevokedAt(now);
        active.setRevokeReason(sanitizedReason);

        DisputeAssignmentJpaEntity saved = assignmentRepository.saveAndFlush(active);

        auditLogRepository.saveAndFlush(DisputeAssignmentAuditLogJpaEntity.builder()
                .auditId(UUID.randomUUID())
                .assignmentId(saved.getAssignmentId())
                .disputeId(saved.getDisputeId())
                .adminId(saved.getAdminId())
                .action("REVOKED")
                .actorId(actorId)
                .reason(sanitizedReason)
                .traceId(MDC.get(TraceIdFilter.MDC_KEY))
                .occurredAt(now)
                .build());

        return toView(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AssignmentView> listActiveAssignments(UUID disputeId) {
        return assignmentRepository
                .findByDisputeIdAndStatusOrderByAssignedAtAscAssignmentIdAsc(disputeId, STATUS_ACTIVE)
                .stream()
                .map(this::toView)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AssignmentView> listActiveAssignmentsByIdentifier(String disputeIdentifier) {
        String sanitizedIdentifier = sanitizeDisputeIdentifier(disputeIdentifier);
        UUID canonicalDisputeId = disputeService.resolveDisputeId(sanitizedIdentifier);
        return listActiveAssignments(canonicalDisputeId);
    }

    private String sanitizeDisputeIdentifier(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Dispute identifier is required");
        }
        String trimmed = raw.trim();
        if (trimmed.length() > 80 || trimmed.contains("/") || trimmed.contains("\\")
                || trimmed.contains("..") || trimmed.contains("%")) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid dispute identifier");
        }
        return trimmed;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AuditEntryView> listAuditLogs(UUID disputeId) {
        return auditLogRepository.findByDisputeIdOrderByOccurredAtAsc(disputeId).stream()
                .map(a -> new AuditEntryView(
                        a.getAuditId(),
                        a.getAssignmentId(),
                        a.getDisputeId(),
                        a.getAdminId(),
                        a.getAction(),
                        a.getActorId(),
                        a.getReason(),
                        a.getTraceId(),
                        a.getOccurredAt()
                ))
                .toList();
    }

    private String normalizeAssignmentRole(String raw) {
        if (raw == null || raw.isBlank()) {
            return "ADMIN";
        }
        String upper = raw.trim().toUpperCase();
        if (!"ADMIN".equals(upper) && !"MODERATOR".equals(upper)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "assignmentRole must be ADMIN or MODERATOR");
        }
        return upper;
    }

    private String sanitizeReason(String reason) {
        if (reason == null || reason.isBlank()) {
            return null;
        }
        String trimmed = reason.trim();
        return trimmed.length() <= 255 ? trimmed : trimmed.substring(0, 255);
    }

    private AssignmentView toView(DisputeAssignmentJpaEntity e) {
        return new AssignmentView(
                e.getAssignmentId(),
                e.getDisputeId(),
                e.getAdminId(),
                e.getAssignmentRole(),
                e.getStatus(),
                e.getAssignedBy(),
                e.getAssignedAt(),
                e.getRevokedBy(),
                e.getRevokedAt(),
                e.getRevokeReason(),
                e.getVersion()
        );
    }
}
