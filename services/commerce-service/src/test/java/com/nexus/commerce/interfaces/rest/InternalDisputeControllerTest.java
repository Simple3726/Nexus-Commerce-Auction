package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.InternalDisputeSnapshotResponse;
import com.nexus.commerce.application.service.DisputeService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.InternalTokenAuthenticationFilter;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(InternalDisputeController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "nexus.internal.token=test-internal-secret-token")
class InternalDisputeControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private DisputeService disputeService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void getDisputeSnapshot_missingOrInvalidTokenOrUserJwt_shouldReject401WithoutCallingService() throws Exception {
        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-8821"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_INVALID_INTERNAL_TOKEN"));

        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-8821")
                        .header("X-Internal-Token", "wrong-token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_INVALID_INTERNAL_TOKEN"));

        // Even an ADMIN or BUYER JWT without X-Internal-Token must be rejected (no permitAll)
        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-8821")
                        .with(jwt().jwt(b -> b.subject(UUID.randomUUID().toString()).claim("role", "ADMIN"))))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(disputeService);
    }

    @Test
    void getDisputeSnapshot_validTokenAndUuidOrDsp_shouldReturnSameCanonicalSnapshotWithoutPaymentInternals() throws Exception {
        UUID disputeId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        InternalDisputeSnapshotResponse snapshot = new InternalDisputeSnapshotResponse(
                disputeId,
                "DSP-100001",
                orderId,
                buyerId,
                "Nguyen Van Buyer",
                sellerId,
                "Nexus Audio Store",
                "Sony WH-1000XM5",
                "Item not as described",
                "OPEN",
                true
        );

        when(disputeService.getInternalDisputeSnapshot("DSP-100001")).thenReturn(snapshot);
        when(disputeService.getInternalDisputeSnapshot(disputeId.toString())).thenReturn(snapshot);

        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-100001")
                        .header("X-Internal-Token", "test-internal-secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.disputeId").value(disputeId.toString()))
                .andExpect(jsonPath("$.data.disputeCode").value("DSP-100001"))
                .andExpect(jsonPath("$.data.buyerId").value(buyerId.toString()))
                .andExpect(jsonPath("$.data.sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.hasVerifiedParticipantUuids").value(true))
                .andExpect(jsonPath("$.data.escrowAmount").doesNotExist())
                .andExpect(jsonPath("$.data.adminNotes").doesNotExist());

        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", disputeId.toString())
                        .header("X-Internal-Token", "test-internal-secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.disputeId").value(disputeId.toString()))
                .andExpect(jsonPath("$.data.disputeCode").value("DSP-100001"));
    }

    @Test
    void getDisputeSnapshot_legacyUnresolvedAndNotFound_shouldMapExpectedErrorCodes() throws Exception {
        when(disputeService.getInternalDisputeSnapshot("DSP-8821"))
                .thenThrow(new BusinessException(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED));
        when(disputeService.getInternalDisputeSnapshot("DSP-MISSING"))
                .thenThrow(new BusinessException(CommerceErrorCode.COM_DISPUTE_NOT_FOUND));

        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-8821")
                        .header("X-Internal-Token", "test-internal-secret-token"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED"))
                .andExpect(jsonPath("$.data").doesNotExist());

        mockMvc.perform(get("/api/v1/internal/commerce/disputes/{identifier}", "DSP-MISSING")
                        .header("X-Internal-Token", "test-internal-secret-token"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COM_DISPUTE_NOT_FOUND"));
    }

    @Test
    void productionProfileWithDefaultToken_shouldFailClosedAtStartup() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        DisputeService mockService = mock(DisputeService.class);

        assertThrows(IllegalStateException.class,
                () -> new InternalDisputeController(
                        mockService,
                        InternalTokenAuthenticationFilter.DEFAULT_LOCAL_TOKEN,
                        prodEnv));
    }
}
