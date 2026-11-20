package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.PrivateConciergeService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.support.Be204ExceptionHandler;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(PrivateConciergeController.class)
@Import({
        SecurityConfig.class,
        CatalogActorResolver.class,
        Be204ExceptionHandler.class,
        GlobalExceptionHandler.class
})
class PrivateConciergeControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private PrivateConciergeService conciergeService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("Anonymous gets 401 across all Private Concierge requester endpoints")
    void anonymousRejected() throws Exception {
        UUID id = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/products/{productId}/concierge-requests", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/concierge-requests/me"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/concierge-requests/{requestId}", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/concierge-requests/{requestId}/cancel", id))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(conciergeService);
    }

    @Test
    @DisplayName("API 07..10 handle JsonAliases, NDA error, SCHEDULED query normalization, and validation errors")
    void submitListDetailCancelAndValidation() throws Exception {
        UUID requesterId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(requesterId, "BUYER"));

        ConciergeRequestResponse sample = new ConciergeRequestResponse(
                reqId, "PRV-INQ-8K4M9P2X7Q", productId, "Rare Watch",
                requesterId, "Tran Thi B", "+84987654321", "b@nexus.vn",
                "WHATSAPP_SIGNAL", "BESPOKE_ACQUISITION", "100K_500K_USD",
                "2026-11-22 (Afternoon)", true, "Vault viewing",
                ConciergeRequestStatus.NEW, Instant.now(), Instant.now()
        );
        when(conciergeService.submitRequest(eq(productId), eq(requesterId), any())).thenReturn(sample);

        String aliasPayload = """
                {
                  "fullName": "Tran Thi B",
                  "phone": "+84987654321",
                  "email": "b@nexus.vn",
                  "contactMethod": "WHATSAPP_SIGNAL",
                  "budgetRange": "100K_500K_USD",
                  "preferredDate": "2026-11-22",
                  "preferredWindow": "Afternoon",
                  "ndaAccepted": true,
                  "notes": "Vault viewing"
                }
                """;
        mockMvc.perform(post("/api/v1/products/{productId}/concierge-requests", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .header("X-User-Id", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(aliasPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.inquiryCode").value("PRV-INQ-8K4M9P2X7Q"))
                .andExpect(jsonPath("$.data.budgetRange").value("100K_500K_USD"));

        verify(conciergeService).submitRequest(eq(productId), eq(requesterId), any());

        // Missing NDA propagated as 400 CAT_CONCIERGE_NDA_REQUIRED
        when(conciergeService.submitRequest(eq(productId), eq(requesterId), any()))
                .thenThrow(new BusinessException(CatalogErrorCode.CONCIERGE_NDA_REQUIRED));
        mockMvc.perform(post("/api/v1/products/{productId}/concierge-requests", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(aliasPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_CONCIERGE_NDA_REQUIRED"));

        // Validation error -> 400
        mockMvc.perform(post("/api/v1/products/{productId}/concierge-requests", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contactName\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        // Query param "SCHEDULED" normalizes cleanly, while invalid enum returns 400 INVALID_REQUEST
        when(conciergeService.listMyRequests(requesterId, ConciergeRequestStatus.CONSULTATION_SCHEDULED, null, 0, 20))
                .thenReturn(new PageResponse<>(List.of(sample), 0, 20, 1L, 1));
        mockMvc.perform(get("/api/v1/concierge-requests/me")
                        .param("status", "SCHEDULED")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(reqId.toString()));

        mockMvc.perform(get("/api/v1/concierge-requests/me")
                        .param("status", "NOT_VALID")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/api/v1/concierge-requests/me")
                        .param("page", "-5")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        when(conciergeService.getRequestDetail(reqId, requesterId, CatalogActorRole.BUYER)).thenReturn(sample);
        mockMvc.perform(get("/api/v1/concierge-requests/{requestId}", reqId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk());

        when(conciergeService.cancelRequest(reqId, requesterId)).thenReturn(sample);
        mockMvc.perform(patch("/api/v1/concierge-requests/{requestId}/cancel", reqId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk());
    }

    private static Jwt jwt(UUID userId, String role) {
        Instant now = Instant.now();
        return Jwt.withTokenValue("mock-jwt-token")
                .header("alg", "RS256")
                .claim("sub", userId.toString())
                .claim("role", role)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(3600))
                .build();
    }
}
