package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.AssignDisputeAdminRequest;
import com.nexus.commerce.application.dto.response.DisputeAssignmentResponse;
import com.nexus.commerce.application.port.out.UserAuthorizationClientPort;
import com.nexus.commerce.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DisputeAssignmentApplicationServiceTest {

    @Mock
    private UserAuthorizationClientPort userAuthorizationClientPort;

    @Mock
    private DisputeAssignmentService disputeAssignmentService;

    private DisputeAssignmentApplicationService orchestrator;

    private UUID actorId;
    private UUID targetAdminId;

    @BeforeEach
    void setUp() {
        orchestrator = new DisputeAssignmentApplicationService(userAuthorizationClientPort, disputeAssignmentService);
        actorId = UUID.randomUUID();
        targetAdminId = UUID.randomUUID();
    }

    private UserAuthorizationSnapshot snapshot(UUID id, String role, String status, boolean active, boolean deleted, boolean eligibleAdmin, List<String> perms) {
        return new UserAuthorizationSnapshot(id, role, status, active, deleted, eligibleAdmin, perms, Instant.now());
    }

    @Test
    void assignAdmin_validActorAndTarget_executesUserCheckOutsideTransactionAndDelegates() {
        when(userAuthorizationClientPort.getUserAuthorization(actorId))
                .thenAnswer(inv -> {
                    assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
                    return Optional.of(snapshot(actorId, "ADMIN", "ACTIVE", true, false, true, List.of("DISPUTE_ASSIGN")));
                });
        when(userAuthorizationClientPort.getUserAuthorization(targetAdminId))
                .thenAnswer(inv -> {
                    assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
                    return Optional.of(snapshot(targetAdminId, "ADMIN", "ACTIVE", true, false, true, List.of()));
                });

        UUID assignmentId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        when(disputeAssignmentService.assignAdmin("DSP-9100", actorId, true, targetAdminId, true, "MODERATOR", "Review"))
                .thenReturn(new DisputeAssignmentService.AssignmentView(
                        assignmentId, disputeId, targetAdminId, "MODERATOR", "ACTIVE",
                        actorId, Instant.now(), null, null, null, 0L));

        DisputeAssignmentResponse res = orchestrator.assignAdmin(
                actorId, "DSP-9100", new AssignDisputeAdminRequest(targetAdminId, "MODERATOR", "Review"));

        assertThat(res.assignmentId()).isEqualTo(assignmentId);
        assertThat(res.adminId()).isEqualTo(targetAdminId);
        assertThat(res.status()).isEqualTo("ACTIVE");
    }

    @Test
    void assignAdmin_callerLacksDisputeAssignOrIsSuspended_throws403WithoutTouchingDb() {
        when(userAuthorizationClientPort.getUserAuthorization(actorId))
                .thenReturn(Optional.of(snapshot(actorId, "ADMIN", "ACTIVE", true, false, true, List.of())));

        assertThatThrownBy(() -> orchestrator.assignAdmin(
                actorId, "DSP-9100", new AssignDisputeAdminRequest(targetAdminId, "ADMIN", "No perm")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);

        when(userAuthorizationClientPort.getUserAuthorization(actorId))
                .thenReturn(Optional.of(snapshot(actorId, "ADMIN", "SUSPENDED", false, false, false, List.of("DISPUTE_ASSIGN"))));

        assertThatThrownBy(() -> orchestrator.assignAdmin(
                actorId, "DSP-9100", new AssignDisputeAdminRequest(targetAdminId, "ADMIN", "Suspended")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);

        verifyNoInteractions(disputeAssignmentService);
    }

    @Test
    void assignAdmin_invalidTargetBuyerSellerSuspendedLocked_orSelfAssign_failsBeforeDbTransaction() {
        when(userAuthorizationClientPort.getUserAuthorization(actorId))
                .thenReturn(Optional.of(snapshot(actorId, "ADMIN", "ACTIVE", true, false, true, List.of("DISPUTE_ASSIGN"))));

        // Self-assign
        assertThatThrownBy(() -> orchestrator.assignAdmin(
                actorId, "DSP-9100", new AssignDisputeAdminRequest(actorId, "ADMIN", "Self")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED);

        for (UserAuthorizationSnapshot badTarget : List.of(
                snapshot(targetAdminId, "BUYER", "ACTIVE", true, false, false, List.of()),
                snapshot(targetAdminId, "SELLER", "ACTIVE", true, false, false, List.of()),
                snapshot(targetAdminId, "ADMIN", "SUSPENDED", false, false, false, List.of()),
                snapshot(targetAdminId, "ADMIN", "LOCKED", true, false, false, List.of())
        )) {
            when(userAuthorizationClientPort.getUserAuthorization(targetAdminId)).thenReturn(Optional.of(badTarget));
            assertThatThrownBy(() -> orchestrator.assignAdmin(
                    actorId, "DSP-9100", new AssignDisputeAdminRequest(targetAdminId, "ADMIN", "Bad")))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode")
                    .isEqualTo(CommerceErrorCode.DISPUTE_ASSIGNMENT_INVALID_TARGET);
        }

        verifyNoInteractions(disputeAssignmentService);
    }

    @Test
    void listAssignments_allowsOrdinaryActiveAdmin_withoutRequiringDisputeAssign() {
        when(userAuthorizationClientPort.getUserAuthorization(actorId))
                .thenReturn(Optional.of(snapshot(actorId, "ADMIN", "ACTIVE", true, false, true, List.of())));
        when(disputeAssignmentService.listActiveAssignmentsByIdentifier("DSP-9100")).thenReturn(List.of());

        assertThat(orchestrator.listActiveAssignments(actorId, "DSP-9100")).isEmpty();
        verify(disputeAssignmentService).listActiveAssignmentsByIdentifier("DSP-9100");
    }

    @Test
    void revokeAssignment_whenActiveTransactionExists_throwsIllegalStateAuth20() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(() -> orchestrator.revokeAssignment(actorId, "DSP-9100", UUID.randomUUID(), "Revoke"))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("outside local database transactions");
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }
}
