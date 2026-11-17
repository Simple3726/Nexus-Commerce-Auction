package com.nexus.notification.chat.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.notification.chat.application.service.ComplaintAssignmentSyncService;
import com.nexus.notification.chat.application.service.ComplaintAssignmentSyncService.SyncResult;
import com.nexus.notification.infrastructure.security.SecurityConfig;
import java.util.UUID;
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
import java.util.Map;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(InternalChatDisputeSyncController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "nexus.internal.token=notif-internal-secret")
class InternalChatDisputeSyncControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ComplaintAssignmentSyncService syncService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void syncEndpoint_rejectsMissingInvalidAndJwtOnlyCredentials_andReconcilesOnValidToken() throws Exception {
        UUID disputeId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-jwt")).thenReturn(new Jwt(
                "admin-jwt", Instant.now().minusSeconds(30), Instant.now().plusSeconds(300),
                Map.of("alg", "RS256"), Map.of("sub", UUID.randomUUID().toString(), "role", "ADMIN")));

        // AUTH-24: Missing X-Internal-Token -> 401
        mockMvc.perform(post("/api/v1/internal/chat/disputes/DSP-900/assignments/sync")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("NOTIF_INVALID_INTERNAL_TOKEN"));

        // Invalid token -> 401
        mockMvc.perform(post("/api/v1/internal/chat/disputes/DSP-900/assignments/sync")
                        .header("X-Internal-Token", "wrong-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("NOTIF_INVALID_INTERNAL_TOKEN"));

        // Client ADMIN JWT alone cannot authenticate internal endpoint -> 401
        mockMvc.perform(post("/api/v1/internal/chat/disputes/DSP-900/assignments/sync")
                        .header("Authorization", "Bearer admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(syncService);

        when(syncService.syncDisputeAssignments("DSP-900", 2L))
                .thenReturn(new SyncResult(disputeId, "DSP-900", 5L, true, 1, 1));

        mockMvc.perform(post("/api/v1/internal/chat/disputes/DSP-900/assignments/sync")
                        .header("X-Internal-Token", "notif-internal-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignmentVersion\":2,\"activeAssignedAdmins\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.deactivatedCount").value(1))
                .andExpect(jsonPath("$.data.assignmentVersion").value(5));

        verify(syncService).syncDisputeAssignments("DSP-900", 2L);
    }
}
