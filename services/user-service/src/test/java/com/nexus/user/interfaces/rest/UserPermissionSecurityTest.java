package com.nexus.user.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.dto.UserPermissionStatusResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserJpaRepository;
import com.nexus.user.infrastructure.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({AdminUserPermissionController.class, InternalUserController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "nexus.internal.token=test-internal-secret")
class UserPermissionSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private UserPermissionService userPermissionService;

    @MockBean
    private WalletService walletService;

    @MockBean
    private ReputationService reputationService;

    @MockBean
    private UserJpaRepository userJpaRepository;

    @MockBean
    private JwtDecoder jwtDecoder;

    private Jwt jwtFor(UUID userId, String role) {
        return new Jwt(
                "jwt-" + role.toLowerCase(),
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "RS256"),
                Map.of("sub", userId.toString(), "role", role)
        );
    }

    @Test
    void adminPermissionApis_rejectAnonymousBuyerSeller_andUnprivilegedAdmin() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID plainAdminId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();

        when(jwtDecoder.decode("buyer-jwt")).thenReturn(jwtFor(buyerId, "BUYER"));
        when(jwtDecoder.decode("seller-jwt")).thenReturn(jwtFor(sellerId, "SELLER"));
        when(jwtDecoder.decode("plain-admin-jwt")).thenReturn(jwtFor(plainAdminId, "ADMIN"));
        when(userPermissionService.grantDisputeAssign(plainAdminId, targetId, "Try"))
                .thenThrow(new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN));
        when(userPermissionService.getDisputeAssignStatus(plainAdminId, targetId))
                .thenThrow(new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN));
        when(userPermissionService.revokeDisputeAssign(plainAdminId, targetId, null))
                .thenThrow(new BusinessException(UserErrorCode.USR_PERMISSION_FORBIDDEN));

        // AUTH-01: Anonymous -> 401
        mockMvc.perform(get("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"test\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId))
                .andExpect(status().isUnauthorized());

        // AUTH-02 & AUTH-03: BUYER & SELLER -> 403 before controller execution
        mockMvc.perform(post("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer buyer-jwt")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"test\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer seller-jwt"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(userPermissionService);

        // AUTH-04: ADMIN without USER_PERMISSION_MANAGE -> 403
        mockMvc.perform(get("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer plain-admin-jwt"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("USR_PERMISSION_FORBIDDEN"));
        mockMvc.perform(post("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer plain-admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Try\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("USR_PERMISSION_FORBIDDEN"));
        mockMvc.perform(delete("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer plain-admin-jwt"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("USR_PERMISSION_FORBIDDEN"));
    }

    @Test
    void adminPermissionApis_governanceManagerSucceeds_andCannotGrantManageViaPayload() throws Exception {
        UUID govAdminId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(jwtDecoder.decode("gov-admin-jwt")).thenReturn(jwtFor(govAdminId, "ADMIN"));

        UserPermissionRecordResponse record = new UserPermissionRecordResponse(
                UUID.randomUUID(), targetId, "DISPUTE_ASSIGN", "ACTIVE", "ADMIN_GRANT",
                govAdminId, Instant.now(), "Approve", null, null, null, 0L
        );
        when(userPermissionService.grantDisputeAssign(eq(govAdminId), eq(targetId), eq("Approve")))
                .thenReturn(record);
        when(userPermissionService.getDisputeAssignStatus(govAdminId, targetId))
                .thenReturn(new UserPermissionStatusResponse(
                        targetId, "DISPUTE_ASSIGN", "ADMIN", "ACTIVE", true, false, true, record, List.of(record)));
        when(userPermissionService.revokeDisputeAssign(govAdminId, targetId, "Done"))
                .thenReturn(new UserPermissionRecordResponse(
                        record.id(), targetId, "DISPUTE_ASSIGN", "REVOKED", "ADMIN_GRANT",
                        govAdminId, record.grantedAt(), "Approve", govAdminId, Instant.now(), "Done", 1L));

        // AUTH-05 & AUTH-15: Client payload attempts to smuggle permissionCode=USER_PERMISSION_MANAGE -> ignored, only DISPUTE_ASSIGN service called
        mockMvc.perform(post("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer gov-admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"permissionCode\":\"USER_PERMISSION_MANAGE\",\"userId\":\"" + govAdminId + "\",\"reason\":\"Approve\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.permissionCode").value("DISPUTE_ASSIGN"));

        verify(userPermissionService).grantDisputeAssign(govAdminId, targetId, "Approve");

        mockMvc.perform(get("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer gov-admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.effective").value(true));

        mockMvc.perform(delete("/api/v1/admin/users/{id}/permissions/dispute-assign", targetId)
                        .header("Authorization", "Bearer gov-admin-jwt")
                        .param("reason", "Done"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REVOKED"));
    }

    @Test
    void internalAuthorizationEndpoint_enforcesInternalTokenFilter_rejectsClientJwt_andReturnsMinimalSnapshot() throws Exception {
        UUID targetId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-jwt")).thenReturn(jwtFor(UUID.randomUUID(), "ADMIN"));

        // AUTH-16: Missing token -> 401 from @Order(1) filter chain (NOT permitAll)
        mockMvc.perform(get("/api/v1/internal/users/{id}/authorization", targetId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        // Invalid token -> 401
        mockMvc.perform(get("/api/v1/internal/users/{id}/authorization", targetId)
                        .header("X-Internal-Token", "wrong-secret"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        // Client ADMIN JWT alone cannot authenticate internal endpoint -> 401
        mockMvc.perform(get("/api/v1/internal/users/{id}/authorization", targetId)
                        .header("Authorization", "Bearer admin-jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        verifyNoInteractions(userPermissionService);

        // AUTH-17: Valid X-Internal-Token -> 200 minimal snapshot without PII/secrets
        when(userPermissionService.getInternalAuthorizationSnapshot(targetId))
                .thenReturn(new InternalUserAuthorizationResponse(
                        targetId, "ADMIN", "ACTIVE", true, false, true, List.of("DISPUTE_ASSIGN"), Instant.now()));

        mockMvc.perform(get("/api/v1/internal/users/{id}/authorization", targetId)
                        .header("X-Internal-Token", "test-internal-secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(targetId.toString()))
                .andExpect(jsonPath("$.data.role").value("ADMIN"))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.deleted").value(false))
                .andExpect(jsonPath("$.data.eligibleAdmin").value(true))
                .andExpect(jsonPath("$.data.permissions[0]").value("DISPUTE_ASSIGN"))
                .andExpect(jsonPath("$.data.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.data.refreshToken").doesNotExist())
                .andExpect(jsonPath("$.data.email").doesNotExist());
    }
}
