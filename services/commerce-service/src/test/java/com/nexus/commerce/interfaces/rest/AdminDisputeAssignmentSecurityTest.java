package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.AssignDisputeAdminRequest;
import com.nexus.commerce.application.dto.response.DisputeAssignmentResponse;
import com.nexus.commerce.application.service.DisputeAssignmentApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminDisputeAssignmentController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminDisputeAssignmentSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private DisputeAssignmentApplicationService applicationService;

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
    void assignmentEndpoints_enforceAuthenticationAndRole_andProtectAnonymousBuyerSeller() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID assignmentId = UUID.randomUUID();

        when(jwtDecoder.decode("buyer-jwt")).thenReturn(jwtFor(buyerId, "BUYER"));
        when(jwtDecoder.decode("seller-jwt")).thenReturn(jwtFor(sellerId, "SELLER"));

        // AUTH-01: Anonymous -> 401
        mockMvc.perform(get("/api/v1/admin/disputes/DSP-9100/assignments"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/disputes/DSP-9100/assignments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adminId\":\"" + targetId + "\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/admin/disputes/DSP-9100/assignments/{aid}", assignmentId))
                .andExpect(status().isUnauthorized());

        // AUTH-02 & AUTH-03: BUYER & SELLER -> 403 before reaching controller
        mockMvc.perform(post("/api/v1/admin/disputes/DSP-9100/assignments")
                        .header("Authorization", "Bearer buyer-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adminId\":\"" + targetId + "\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/admin/disputes/DSP-9100/assignments/{aid}", assignmentId)
                        .header("Authorization", "Bearer seller-jwt"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/disputes/DSP-9100/assignments")
                        .header("Authorization", "Bearer seller-jwt"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(applicationService);
    }

    @Test
    void assignmentEndpoints_enforceLiveDisputeAssignAndFailClosed503() throws Exception {
        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        UUID assignmentId = UUID.randomUUID();

        when(jwtDecoder.decode("admin-jwt")).thenReturn(jwtFor(actorId, "ADMIN"));

        // AUTH-04 / AUTH-06 / AUTH-07: ADMIN without DISPUTE_ASSIGN / revoked / suspended -> 403 on write
        when(applicationService.assignAdmin(eq(actorId), eq("DSP-9100"), any(AssignDisputeAdminRequest.class)))
                .thenThrow(new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN));
        mockMvc.perform(post("/api/v1/admin/disputes/DSP-9100/assignments")
                        .header("Authorization", "Bearer admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adminId\":\"" + targetId + "\",\"assignmentRole\":\"MODERATOR\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_DISPUTE_ASSIGNMENT_FORBIDDEN"));

        // Read endpoint succeeds for active ADMIN even without write authority
        DisputeAssignmentResponse sample = new DisputeAssignmentResponse(
                assignmentId, disputeId, targetId, "MODERATOR", "ACTIVE", actorId, Instant.now(), null, null, null, 0L);
        when(applicationService.listActiveAssignments(actorId, "DSP-9100")).thenReturn(List.of(sample));
        mockMvc.perform(get("/api/v1/admin/disputes/DSP-9100/assignments")
                        .header("Authorization", "Bearer admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].assignmentId").value(assignmentId.toString()));

        // AUTH-05: Authorized DISPUTE_ASSIGN -> 201 Created & 200 OK on revoke
        when(applicationService.assignAdmin(eq(actorId), eq("DSP-9100"), any(AssignDisputeAdminRequest.class)))
                .thenReturn(sample);
        mockMvc.perform(post("/api/v1/admin/disputes/DSP-9100/assignments")
                        .header("Authorization", "Bearer admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adminId\":\"" + targetId + "\",\"assignmentRole\":\"MODERATOR\",\"reason\":\"Assign\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"));

        // AUTH-13: User Service unavailable -> 503
        when(applicationService.revokeAssignment(actorId, "DSP-9100", assignmentId, "Shift"))
                .thenThrow(new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE));
        mockMvc.perform(delete("/api/v1/admin/disputes/DSP-9100/assignments/{aid}", assignmentId)
                        .header("Authorization", "Bearer admin-jwt")
                        .param("reason", "Shift"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_USER_SERVICE_UNAVAILABLE"));
    }
}
