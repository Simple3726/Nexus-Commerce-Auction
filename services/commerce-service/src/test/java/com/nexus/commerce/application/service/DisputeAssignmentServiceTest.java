package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.InternalDisputeSnapshotResponse;
import com.nexus.commerce.application.service.DisputeAssignmentService.AssignmentView;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentAuditLogJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentAuditLogJpaRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeAssignmentJpaRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DisputeAssignmentServiceTest {

    @Mock
    private DisputeJpaRepository disputeRepository;

    @Mock
    private DisputeAssignmentJpaRepository assignmentRepository;

    @Mock
    private DisputeAssignmentAuditLogJpaRepository auditLogRepository;

    @Mock
    private DisputeService disputeService;

    private DisputeAssignmentServiceImpl service;

    private UUID disputeId;
    private UUID supervisorId;
    private UUID admin1Id;

    @BeforeEach
    void setUp() {
        service = new DisputeAssignmentServiceImpl(
                disputeRepository, assignmentRepository, auditLogRepository, disputeService);
        disputeId = UUID.randomUUID();
        supervisorId = UUID.randomUUID();
        admin1Id = UUID.randomUUID();
    }

    private void stubValidDisputeLookup() {
        when(disputeService.getInternalDisputeSnapshot("DSP-9001"))
                .thenReturn(new InternalDisputeSnapshotResponse(
                        disputeId, "DSP-9001", null, UUID.randomUUID(), "Buyer",
                        UUID.randomUUID(), "Seller", "Item", "Reason", "OPEN", true));
        when(disputeRepository.findByIdForUpdate(disputeId))
                .thenReturn(Optional.of(DisputeJpaEntity.builder().disputeId(disputeId).disputeCode("DSP-9001").build()));
    }

    @Test
    void assignAdmin_validAuthorityAndTarget_shouldPersistActiveAssignmentAndAuditLog() {
        stubValidDisputeLookup();
        when(assignmentRepository.findByDisputeIdAndAdminIdAndStatus(disputeId, admin1Id, "ACTIVE"))
                .thenReturn(Optional.empty());
        when(assignmentRepository.countByDisputeIdAndStatus(disputeId, "ACTIVE")).thenReturn(0L);
        when(assignmentRepository.existsByDisputeId(disputeId)).thenReturn(false);
        when(assignmentRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(auditLogRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        AssignmentView view = service.assignAdmin(
                "DSP-9001", supervisorId, true, admin1Id, true, "MODERATOR", "Assign case handler");

        assertThat(view.disputeId()).isEqualTo(disputeId);
        assertThat(view.adminId()).isEqualTo(admin1Id);
        assertThat(view.assignmentRole()).isEqualTo("MODERATOR");
        assertThat(view.status()).isEqualTo("ACTIVE");
        assertThat(view.assignedBy()).isEqualTo(supervisorId);

        ArgumentCaptor<DisputeAssignmentAuditLogJpaEntity> auditCap =
                ArgumentCaptor.forClass(DisputeAssignmentAuditLogJpaEntity.class);
        verify(auditLogRepository).saveAndFlush(auditCap.capture());
        assertThat(auditCap.getValue().getAction()).isEqualTo("ASSIGNED");
        assertThat(auditCap.getValue().getActorId()).isEqualTo(supervisorId);
        assertThat(auditCap.getValue().getAdminId()).isEqualTo(admin1Id);
    }

    @Test
    void assignAdmin_unverifiedAuthorityNonAdminTargetOrSelfAssign_shouldFailClosed() {
        assertThatThrownBy(() -> service.assignAdmin(
                "DSP-9001", supervisorId, false, admin1Id, true, "ADMIN", "Unauthorized caller"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);

        assertThatThrownBy(() -> service.assignAdmin(
                "DSP-9001", supervisorId, true, admin1Id, false, "ADMIN", "Buyer cannot be assigned"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_INVALID_TARGET);

        assertThatThrownBy(() -> service.assignAdmin(
                "DSP-9001", supervisorId, true, supervisorId, true, "ADMIN", "Self-assign"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED);

        verifyNoInteractions(assignmentRepository, auditLogRepository);
    }

    @Test
    void assignAdmin_duplicateOrExceedingMaxThree_shouldRejectConflict() {
        stubValidDisputeLookup();
        when(assignmentRepository.findByDisputeIdAndAdminIdAndStatus(disputeId, admin1Id, "ACTIVE"))
                .thenReturn(Optional.of(DisputeAssignmentJpaEntity.builder().assignmentId(UUID.randomUUID()).build()));

        assertThatThrownBy(() -> service.assignAdmin(
                "DSP-9001", supervisorId, true, admin1Id, true, "ADMIN", "Duplicate"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_ALREADY_ACTIVE);

        UUID admin4Id = UUID.randomUUID();
        when(assignmentRepository.findByDisputeIdAndAdminIdAndStatus(disputeId, admin4Id, "ACTIVE"))
                .thenReturn(Optional.empty());
        when(assignmentRepository.countByDisputeIdAndStatus(disputeId, "ACTIVE")).thenReturn(3L);

        assertThatThrownBy(() -> service.assignAdmin(
                "DSP-9001", supervisorId, true, admin4Id, true, "ADMIN", "Fourth admin"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_LIMIT_EXCEEDED);
    }

    @Test
    void revokeAndReassign_shouldSetRevokedMetadataAndAppendAuditLogs() {
        stubValidDisputeLookup();
        DisputeAssignmentJpaEntity existingActive = DisputeAssignmentJpaEntity.builder()
                .assignmentId(UUID.randomUUID())
                .disputeId(disputeId)
                .adminId(admin1Id)
                .assignmentRole("ADMIN")
                .status("ACTIVE")
                .assignedBy(supervisorId)
                .assignedAt(Instant.now().minusSeconds(60))
                .build();

        when(assignmentRepository.findByDisputeIdAndAdminIdAndStatus(disputeId, admin1Id, "ACTIVE"))
                .thenReturn(Optional.of(existingActive))
                .thenReturn(Optional.empty());
        when(assignmentRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(auditLogRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        AssignmentView revoked = service.revokeAssignment("DSP-9001", supervisorId, true, admin1Id, "Shift ended");
        assertThat(revoked.status()).isEqualTo("REVOKED");
        assertThat(revoked.revokedBy()).isEqualTo(supervisorId);
        assertThat(revoked.revokedAt()).isNotNull();

        UUID admin2Id = UUID.randomUUID();
        when(assignmentRepository.findByDisputeIdAndAdminIdAndStatus(disputeId, admin2Id, "ACTIVE"))
                .thenReturn(Optional.empty());
        when(assignmentRepository.countByDisputeIdAndStatus(disputeId, "ACTIVE")).thenReturn(0L);
        when(assignmentRepository.existsByDisputeId(disputeId)).thenReturn(true);

        AssignmentView reassigned = service.assignAdmin(
                "DSP-9001", supervisorId, true, admin2Id, true, "ADMIN", "Handover");
        assertThat(reassigned.status()).isEqualTo("ACTIVE");

        ArgumentCaptor<DisputeAssignmentAuditLogJpaEntity> auditCap =
                ArgumentCaptor.forClass(DisputeAssignmentAuditLogJpaEntity.class);
        verify(auditLogRepository, org.mockito.Mockito.times(2)).saveAndFlush(auditCap.capture());
        assertThat(auditCap.getAllValues())
                .extracting(DisputeAssignmentAuditLogJpaEntity::getAction)
                .containsExactly("REVOKED", "REASSIGNED");
    }
}
