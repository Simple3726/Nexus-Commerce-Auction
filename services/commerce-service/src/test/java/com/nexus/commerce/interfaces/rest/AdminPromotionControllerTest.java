package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminPromotionController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminPromotionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PromotionService promotionService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private PromotionResponse samplePromotion;
    private UUID promoId;
    private UUID adminId;

    @BeforeEach
    void setUp() {
        promoId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        samplePromotion = PromotionResponse.builder()
                .id(promoId.toString())
                .code("SUMMER2026")
                .name("Summer Festival Extravaganza")
                .creatorRole("ADMIN")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(20))
                .discountLabel("20% OFF")
                .minSpend("80.000 ₫")
                .maxCap("50.000 ₫")
                .limit(5000)
                .used(3420)
                .status("ACTIVE")
                .scope("GLOBAL")
                .targetAudience("All Verified Customers")
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/promotions: 401 Unauthorized without JWT")
    void getPromotions_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/admin/promotions"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/v1/admin/promotions: 403 Forbidden with ROLE_SELLER")
    void getPromotions_asSeller_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/admin/promotions")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/admin/promotions: 200 OK with ROLE_ADMIN")
    void getPromotions_asAdmin_returnsList() throws Exception {
        when(promotionService.getAdminPromotions(any(), any(), any())).thenReturn(List.of(samplePromotion));

        mockMvc.perform(get("/api/v1/admin/promotions")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("SUMMER2026"))
                .andExpect(jsonPath("$.data[0].name").value("Summer Festival Extravaganza"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/promotions/{id}: 200 OK with ROLE_ADMIN")
    void getPromotion_returnsDetail() throws Exception {
        when(promotionService.getAdminPromotionById(promoId)).thenReturn(samplePromotion);

        mockMvc.perform(get("/api/v1/admin/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SUMMER2026"));
    }

    @Test
    @DisplayName("POST /api/v1/admin/promotions: 201 Created with ROLE_ADMIN")
    void createPromotion_success() throws Exception {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("WINTER30")
                .name("Winter Holiday Special")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(30))
                .build();

        when(promotionService.createAdminPromotion(any(CreatePromotionRequest.class))).thenReturn(samplePromotion);

        mockMvc.perform(post("/api/v1/admin/promotions")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SUMMER2026"));
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/promotions/{id}: 200 OK with ROLE_ADMIN")
    void deletePromotion_success() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(promotionService).deleteAdminPromotion(eq(promoId));
    }
}
