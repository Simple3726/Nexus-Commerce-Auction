package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.port.UserPermissionRepository;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserPermission;
import com.nexus.user.domain.model.UserPermissionCode;
import com.nexus.user.domain.model.UserPermissionGrantSource;
import com.nexus.user.domain.model.UserPermissionStatus;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserPermissionServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserPermissionRepository userPermissionRepository;

    @Mock
    private AdminAuditLogService adminAuditLogService;

    private UserPermissionServiceImpl service;

    private UUID managerId;
    private UUID targetAdminId;
    private User activeManager;
    private User activeTargetAdmin;

    @BeforeEach
    void setUp() {
        service = new UserPermissionServiceImpl(userRepository, userPermissionRepository, adminAuditLogService);
        managerId = UUID.randomUUID();
        targetAdminId = UUID.randomUUID();
        activeManager = User.builder()
                .id(managerId)
                .fullName("Governance Lead")
                .role("ADMIN")
                .status("ACTIVE")
                .active(true)
                .build();
        activeTargetAdmin = User.builder()
                .id(targetAdminId)
                .fullName("Dispute Lead")
                .role("ADMIN")
                .status("ACTIVE")
                .active(true)
                .build();
    }

    private void stubAuthorizedCaller() {
        when(userRepository.findById(managerId)).thenReturn(Optional.of(activeManager));
        when(userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                managerId, UserPermissionCode.USER_PERMISSION_MANAGE, UserPermissionStatus.ACTIVE))
                .thenReturn(true);
    }

    @Test
    void grantDisputeAssign_validGovernanceManagerAndActiveTarget_grantsAndAudits() {
        stubAuthorizedCaller();
        when(userRepository.findByIdWithLock(targetAdminId)).thenReturn(Optional.of(activeTargetAdmin));
        when(userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                targetAdminId, UserPermissionCode.DISPUTE_ASSIGN, UserPermissionStatus.ACTIVE))
                .thenReturn(false);
        when(userPermissionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        UserPermissionRecordResponse resp = service.grantDisputeAssign(managerId, targetAdminId, "Lead arbitrator");

        assertThat(resp.userId()).isEqualTo(targetAdminId);
        assertThat(resp.permissionCode()).isEqualTo("DISPUTE_ASSIGN");
        assertThat(resp.status()).isEqualTo("ACTIVE");
        assertThat(resp.grantSource()).isEqualTo("ADMIN_GRANT");
        assertThat(resp.grantedBy()).isEqualTo(managerId);
        assertThat(resp.grantReason()).isEqualTo("Lead arbitrator");

        ArgumentCaptor<Map<String, Object>> auditCap = ArgumentCaptor.forClass(Map.class);
        verify(adminAuditLogService).recordAudit(
                eq("ADMIN_PERMISSION_GRANTED"),
                eq("auth"),
                eq(managerId.toString()),
                eq("Governance Lead"),
                eq("ADMIN"),
                eq("127.0.0.1"),
                eq("USER_PERMISSION"),
                eq(targetAdminId.toString()),
                auditCap.capture()
        );
        assertThat(auditCap.getValue())
                .containsEntry("permissionCode", "DISPUTE_ASSIGN")
                .containsEntry("event", "GRANTED")
                .containsEntry("targetUserId", targetAdminId.toString());
    }

    @Test
    void grantDisputeAssign_callerWithoutManagePermissionOrInactive_throws403() {
        when(userRepository.findById(managerId)).thenReturn(Optional.of(activeManager));
        when(userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                managerId, UserPermissionCode.USER_PERMISSION_MANAGE, UserPermissionStatus.ACTIVE))
                .thenReturn(false);

        assertThatThrownBy(() -> service.grantDisputeAssign(managerId, targetAdminId, "Unauthorized"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(UserErrorCode.USR_PERMISSION_FORBIDDEN);

        verifyNoInteractions(adminAuditLogService);

        User suspendedManager = User.builder()
                .id(managerId).role("ADMIN").status("SUSPENDED").active(false).build();
        when(userRepository.findById(managerId)).thenReturn(Optional.of(suspendedManager));
        assertThatThrownBy(() -> service.grantDisputeAssign(managerId, targetAdminId, "Suspended caller"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(UserErrorCode.USR_PERMISSION_FORBIDDEN);
    }

    @Test
    void grantDisputeAssign_selfGrant_throws400() {
        stubAuthorizedCaller();

        assertThatThrownBy(() -> service.grantDisputeAssign(managerId, managerId, "Self"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(UserErrorCode.USR_CANNOT_SELF_GRANT_PERMISSION);

        verifyNoInteractions(adminAuditLogService);
    }

    @Test
    void grantDisputeAssign_invalidTargets_buyerSellerSuspendedLockedDeleted_failClosed() {
        stubAuthorizedCaller();

        for (User invalidTarget : List.of(
                User.builder().id(targetAdminId).role("BUYER").status("ACTIVE").active(true).build(),
                User.builder().id(targetAdminId).role("SELLER").status("ACTIVE").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("SUSPENDED").active(false).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("LOCKED").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("ACTIVE").active(false).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("ACTIVE").active(true).deletedAt(Instant.now()).build()
        )) {
            when(userRepository.findByIdWithLock(targetAdminId)).thenReturn(Optional.of(invalidTarget));
            assertThatThrownBy(() -> service.grantDisputeAssign(managerId, targetAdminId, "Bad target"))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode")
                    .isEqualTo(UserErrorCode.USR_PERMISSION_INVALID_TARGET);
        }

        verifyNoInteractions(adminAuditLogService);
    }

    @Test
    void grantDisputeAssign_duplicateActive_throws409() {
        stubAuthorizedCaller();
        when(userRepository.findByIdWithLock(targetAdminId)).thenReturn(Optional.of(activeTargetAdmin));
        when(userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                targetAdminId, UserPermissionCode.DISPUTE_ASSIGN, UserPermissionStatus.ACTIVE))
                .thenReturn(true);

        assertThatThrownBy(() -> service.grantDisputeAssign(managerId, targetAdminId, "Duplicate"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(UserErrorCode.USR_PERMISSION_ALREADY_ACTIVE);

        verifyNoInteractions(adminAuditLogService);
    }

    @Test
    void grantDisputeAssign_auditFailure_isNotSwallowed() {
        stubAuthorizedCaller();
        when(userRepository.findByIdWithLock(targetAdminId)).thenReturn(Optional.of(activeTargetAdmin));
        when(userPermissionRepository.existsByUserIdAndPermissionCodeAndStatus(
                targetAdminId, UserPermissionCode.DISPUTE_ASSIGN, UserPermissionStatus.ACTIVE))
                .thenReturn(false);
        when(userPermissionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(adminAuditLogService.recordAudit(any(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new IllegalStateException("Audit store failure"));

        assertThatThrownBy(() -> service.grantDisputeAssign(managerId, targetAdminId, "Must rollback"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Audit store failure");
    }

    @Test
    void revokeDisputeAssign_activeGrant_revokesAndAudits() {
        stubAuthorizedCaller();
        when(userRepository.findByIdWithLock(targetAdminId)).thenReturn(Optional.of(activeTargetAdmin));
        UserPermission activeGrant = UserPermission.builder()
                .id(UUID.randomUUID())
                .userId(targetAdminId)
                .permissionCode(UserPermissionCode.DISPUTE_ASSIGN)
                .status(UserPermissionStatus.ACTIVE)
                .grantSource(UserPermissionGrantSource.ADMIN_GRANT)
                .grantedBy(managerId)
                .grantedAt(Instant.now().minusSeconds(60))
                .build();
        when(userPermissionRepository.findByUserIdAndPermissionCodeAndStatus(
                targetAdminId, UserPermissionCode.DISPUTE_ASSIGN, UserPermissionStatus.ACTIVE))
                .thenReturn(Optional.of(activeGrant));
        when(userPermissionRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        UserPermissionRecordResponse resp = service.revokeDisputeAssign(managerId, targetAdminId, "Rotation ended");

        assertThat(resp.status()).isEqualTo("REVOKED");
        assertThat(resp.revokedBy()).isEqualTo(managerId);
        assertThat(resp.revokedAt()).isNotNull();
        assertThat(resp.revokeReason()).isEqualTo("Rotation ended");

        verify(adminAuditLogService).recordAudit(
                eq("ADMIN_PERMISSION_REVOKED"), eq("auth"), eq(managerId.toString()),
                eq("Governance Lead"), eq("ADMIN"), eq("127.0.0.1"),
                eq("USER_PERMISSION"), eq(targetAdminId.toString()), any()
        );
    }

    @Test
    void getInternalAuthorizationSnapshot_ineligibleOrUnknownStatus_clearsEffectivePermissionsFailClosed() {
        UserPermission activeAssign = UserPermission.builder()
                .id(UUID.randomUUID())
                .userId(targetAdminId)
                .permissionCode(UserPermissionCode.DISPUTE_ASSIGN)
                .status(UserPermissionStatus.ACTIVE)
                .grantSource(UserPermissionGrantSource.ADMIN_GRANT)
                .grantedBy(managerId)
                .grantedAt(Instant.now())
                .build();

        when(userRepository.findById(targetAdminId)).thenReturn(Optional.of(activeTargetAdmin));
        when(userPermissionRepository.findByUserIdAndStatus(targetAdminId, UserPermissionStatus.ACTIVE))
                .thenReturn(List.of(activeAssign));

        InternalUserAuthorizationResponse eligible = service.getInternalAuthorizationSnapshot(targetAdminId);
        assertThat(eligible.eligibleAdmin()).isTrue();
        assertThat(eligible.permissions()).containsExactly("DISPUTE_ASSIGN");

        for (User ineligibleUser : List.of(
                User.builder().id(targetAdminId).role("BUYER").status("ACTIVE").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("SUSPENDED").active(false).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("LOCKED").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("BLOCKED").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("MYSTERY_STATE").active(true).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("ACTIVE").active(false).build(),
                User.builder().id(targetAdminId).role("ADMIN").status("ACTIVE").active(true).deletedAt(Instant.now()).build()
        )) {
            when(userRepository.findById(targetAdminId)).thenReturn(Optional.of(ineligibleUser));
            InternalUserAuthorizationResponse snap = service.getInternalAuthorizationSnapshot(targetAdminId);
            assertThat(snap.eligibleAdmin()).isFalse();
            assertThat(snap.permissions()).isEmpty();
        }
    }

    @Test
    void verifyBootstrapGovernanceState_missingOrInactiveRootAdmin_failsClosedWithNoFallback() {
        when(userRepository.findById(UserPermissionServiceImpl.V5_ROOT_ADMIN_ID)).thenReturn(Optional.empty());
        UserPermissionService.BootstrapStatus missing = service.verifyBootstrapGovernanceState();
        assertThat(missing.rootAdminEligible()).isFalse();
        assertThat(missing.bootstrapManagePermissionActive()).isFalse();

        User suspendedRoot = User.builder()
                .id(UserPermissionServiceImpl.V5_ROOT_ADMIN_ID)
                .role("ADMIN").status("SUSPENDED").active(false).build();
        when(userRepository.findById(UserPermissionServiceImpl.V5_ROOT_ADMIN_ID)).thenReturn(Optional.of(suspendedRoot));
        UserPermissionService.BootstrapStatus suspended = service.verifyBootstrapGovernanceState();
        assertThat(suspended.rootAdminEligible()).isFalse();
        assertThat(suspended.bootstrapManagePermissionActive()).isFalse();
    }
}
