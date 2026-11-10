package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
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

@WebMvcTest(SellerPromotionController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SellerPromotionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PromotionService promotionService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID sellerId;
    private UUID promoId;
    private PromotionResponse sampleSellerPromo;

    @BeforeEach
    void setUp() {
        sellerId = UUID.fromString("22222222-2222-4222-8222-222222222222");
        promoId = UUID.randomUUID();

        sampleSellerPromo = PromotionResponse.builder()
                .id(promoId.toString())
                .code("SHOPWELCOME")
                .name("Shop Welcome Voucher")
                .creatorRole("SELLER")
                .sellerId(sellerId.toString())
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(15))
                .discountLabel("15% OFF")
                .minSpend("300.000 ₫")
                .maxCap("100.000 ₫")
                .limit(200)
                .used(42)
                .status("ACTIVE")
                .scope("SHOP_ALL")
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions: 401 Unauthorized without JWT")
    void getSellerPromotions_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/seller/promotions"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions: 403 Forbidden with ROLE_BUYER")
    void getSellerPromotions_asBuyer_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/seller/promotions")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions: 403 Forbidden with ROLE_ADMIN (Admin does not manage store promotions)")
    void getSellerPromotions_asAdmin_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/seller/promotions")
                        .with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions: 200 OK with ROLE_SELLER extracts sellerId from JWT")
    void getSellerPromotions_asSeller_returnsList() throws Exception {
        when(promotionService.getSellerPromotions(eq(sellerId), any(), any(), any()))
                .thenReturn(List.of(sampleSellerPromo));

        mockMvc.perform(get("/api/v1/seller/promotions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("SHOPWELCOME"))
                .andExpect(jsonPath("$.data[0].sellerId").value(sellerId.toString()));
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions/{id}: 200 OK with ROLE_SELLER")
    void getSellerPromotion_returnsDetail() throws Exception {
        when(promotionService.getSellerPromotionById(eq(sellerId), eq(promoId)))
                .thenReturn(sampleSellerPromo);

        mockMvc.perform(get("/api/v1/seller/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SHOPWELCOME"));
    }

    @Test
    @DisplayName("GET /api/v1/seller/promotions/{id}: 403 Forbidden when accessing another seller's promotion")
    void getSellerPromotion_crossSeller_returns403() throws Exception {
        when(promotionService.getSellerPromotionById(eq(sellerId), eq(promoId)))
                .thenThrow(new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                        "You do not have permission to access or modify this promotion"));

        mockMvc.perform(get("/api/v1/seller/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("COM_PROMOTION_FORBIDDEN"));
    }

    @Test
    @DisplayName("POST /api/v1/seller/promotions: 201 Created with ROLE_SELLER forces authenticated sellerId")
    void createSellerPromotion_success() throws Exception {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("SHOP50K")
                .name("Shop Flat 50k Discount")
                .scope("SHOP_ALL")
                .discountType("FIXED_AMOUNT")
                .discountValue(BigDecimal.valueOf(50000))
                .build();

        when(promotionService.createSellerPromotion(eq(sellerId), any(CreatePromotionRequest.class)))
                .thenReturn(sampleSellerPromo);

        mockMvc.perform(post("/api/v1/seller/promotions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SHOPWELCOME"));
    }

    @Test
    @DisplayName("PUT /api/v1/seller/promotions/{id}: 200 OK with ROLE_SELLER")
    void updateSellerPromotion_success() throws Exception {
        UpdatePromotionRequest request = UpdatePromotionRequest.builder()
                .name("Updated Shop Voucher")
                .build();

        when(promotionService.updateSellerPromotion(eq(sellerId), eq(promoId), any(UpdatePromotionRequest.class)))
                .thenReturn(sampleSellerPromo);

        mockMvc.perform(put("/api/v1/seller/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("PATCH /api/v1/seller/promotions/{id}/status: 200 OK with ROLE_SELLER")
    void updateSellerPromotionStatus_success() throws Exception {
        UpdatePromotionRequest request = UpdatePromotionRequest.builder()
                .status("PAUSED")
                .build();

        sampleSellerPromo.setStatus("PAUSED");
        when(promotionService.updateSellerPromotionStatus(eq(sellerId), eq(promoId), eq("PAUSED")))
                .thenReturn(sampleSellerPromo);

        mockMvc.perform(patch("/api/v1/seller/promotions/{id}/status", promoId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PAUSED"));
    }

    @Test
    @DisplayName("DELETE /api/v1/seller/promotions/{id}: 200 OK with ROLE_SELLER")
    void deleteSellerPromotion_success() throws Exception {
        mockMvc.perform(delete("/api/v1/seller/promotions/{id}", promoId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(promotionService).deleteSellerPromotion(eq(sellerId), eq(promoId));
    }
}
