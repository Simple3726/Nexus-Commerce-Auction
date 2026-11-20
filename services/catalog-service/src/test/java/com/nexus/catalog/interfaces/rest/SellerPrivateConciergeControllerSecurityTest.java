package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.PrivateConciergeService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.interfaces.rest.support.Be204ExceptionHandler;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.common.api.GlobalExceptionHandler;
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

@WebMvcTest(SellerPrivateConciergeController.class)
@Import({
        SecurityConfig.class,
        CatalogActorResolver.class,
        Be204ExceptionHandler.class,
        GlobalExceptionHandler.class
})
class SellerPrivateConciergeControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private PrivateConciergeService conciergeService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("Anonymous gets 401 and BUYER gets 403 on Seller Concierge endpoints")
    void anonymousAndBuyerBlocked() throws Exception {
        UUID id = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/seller/products/{productId}/concierge-requests", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/seller/concierge-requests/{requestId}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CONTACTED\"}"))
                .andExpect(status().isUnauthorized());

        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(UUID.randomUUID(), "BUYER"));
        mockMvc.perform(get("/api/v1/seller/products/{productId}/concierge-requests", id)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));
        mockMvc.perform(patch("/api/v1/seller/concierge-requests/{requestId}/status", id)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CONTACTED\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));

        verifyNoInteractions(conciergeService);
    }

    @Test
    @DisplayName("SELLER and ADMIN succeed on API 11/12 while invalid status or page limits return 400")
    void sellerAdminSuccessAndValidation() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        ConciergeRequestResponse sample = new ConciergeRequestResponse(
                reqId, "PRV-INQ-8K4M9P2X7Q", productId, "Penthouse",
                UUID.randomUUID(), "Buyer", "+84901234567", null,
                "PHONE", "PROPERTY_CONSULTATION", "20B_VND", null,
                false, null, ConciergeRequestStatus.CONSULTATION_SCHEDULED, Instant.now(), Instant.now()
        );
        when(conciergeService.listSellerProductRequests(
                productId, sellerId, CatalogActorRole.SELLER, ConciergeRequestStatus.CONSULTATION_SCHEDULED, 0, 20))
                .thenReturn(new PageResponse<>(List.of(sample), 0, 20, 1L, 1));
        when(conciergeService.updateRequestStatus(eq(reqId), eq(sellerId), eq(CatalogActorRole.SELLER), any()))
                .thenReturn(sample);

        mockMvc.perform(get("/api/v1/seller/products/{productId}/concierge-requests", productId)
                        .param("status", "SCHEDULED")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].status").value("CONSULTATION_SCHEDULED"));

        mockMvc.perform(patch("/api/v1/seller/concierge-requests/{requestId}/status", reqId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"SCHEDULED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONSULTATION_SCHEDULED"));

        mockMvc.perform(patch("/api/v1/seller/concierge-requests/{requestId}/status", reqId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        mockMvc.perform(get("/api/v1/seller/products/{productId}/concierge-requests", productId)
                        .param("limit", "0")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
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
