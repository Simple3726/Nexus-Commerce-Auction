package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.service.DisputeService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminDisputeController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminDisputeSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private DisputeService disputeService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private Jwt buildJwt(String role) {
        return new Jwt(
                "token-" + role.toLowerCase(),
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "HS256"),
                Map.of("sub", UUID.randomUUID().toString(), "role", role)
        );
    }

    @Test
    void adminDisputeEndpoints_anonymousShouldReturn401_andBuyerSellerShouldReturn403() throws Exception {
        when(jwtDecoder.decode("buyer-token")).thenReturn(buildJwt("BUYER"));
        when(jwtDecoder.decode("seller-token")).thenReturn(buildJwt("SELLER"));

        mockMvc.perform(get("/api/v1/admin/disputes"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/disputes/DSP-8821"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/disputes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disputeId\":\"DSP-8821\",\"resolutionType\":\"refund_buyer\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/disputes")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/disputes/DSP-8821")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/disputes")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disputeId\":\"DSP-8821\",\"resolutionType\":\"refund_buyer\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(disputeService);
    }

    @Test
    void adminDisputeEndpoints_adminRoleShouldSucceed() throws Exception {
        when(jwtDecoder.decode("admin-token")).thenReturn(buildJwt("ADMIN"));
        DisputeResponse sample = DisputeResponse.builder().id("DSP-8821").status("OPEN").build();
        when(disputeService.getAllDisputes()).thenReturn(List.of(sample));
        when(disputeService.getDisputeByCode("DSP-8821")).thenReturn(sample);
        when(disputeService.arbitrateDispute(any())).thenReturn(sample);

        mockMvc.perform(get("/api/v1/admin/disputes")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value("DSP-8821"));

        mockMvc.perform(get("/api/v1/admin/disputes/DSP-8821")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value("DSP-8821"));

        mockMvc.perform(post("/api/v1/admin/disputes")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disputeId\":\"DSP-8821\",\"resolutionType\":\"refund_buyer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}
