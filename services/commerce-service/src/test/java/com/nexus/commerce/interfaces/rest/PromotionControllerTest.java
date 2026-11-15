package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PromotionController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class PromotionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private PromotionService promotionService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("GET /api/v1/promotions returns list of available promotions")
    void getPromotions_returnsList() throws Exception {
        PromotionResponse promo = PromotionResponse.builder()
                .id("promo-1")
                .code("SUMMER2026")
                .name("Summer Sale")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(15))
                .status("ACTIVE")
                .build();

        when(promotionService.getAvailablePromotions()).thenReturn(List.of(promo));

        mockMvc.perform(get("/api/v1/promotions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("SUMMER2026"));
    }

    @Test
    @DisplayName("GET /api/v1/promotions/available returns available promotions")
    void getAvailablePromotions_returnsList() throws Exception {
        PromotionResponse promo = PromotionResponse.builder()
                .id("promo-2")
                .code("FREESHIP")
                .name("Free Ship 30k")
                .discountType("FREE_SHIPPING")
                .discountValue(BigDecimal.valueOf(30000))
                .status("ACTIVE")
                .build();

        when(promotionService.getAvailablePromotions()).thenReturn(List.of(promo));

        mockMvc.perform(get("/api/v1/promotions/available"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("FREESHIP"));
    }

    @Test
    @DisplayName("GET /api/v1/promotions/active returns active promotions for checkout")
    void getActivePromotions_returnsList() throws Exception {
        PromotionResponse promo = PromotionResponse.builder()
                .id("promo-3")
                .code("NOV2026NEW06")
                .name("New User Voucher 30k")
                .discountType("FIXED")
                .discountValue(BigDecimal.valueOf(30000))
                .status("ACTIVE")
                .build();

        when(promotionService.getAvailablePromotions()).thenReturn(List.of(promo));

        mockMvc.perform(get("/api/v1/promotions/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("NOV2026NEW06"));
    }

    @Test
    @DisplayName("GET /api/v1/promotions/active with sellerId returns filtered active promotions")
    void getActivePromotions_withSellerId_returnsFilteredList() throws Exception {
        java.util.UUID sellerId = java.util.UUID.randomUUID();
        PromotionResponse promo = PromotionResponse.builder()
                .id("promo-seller-active")
                .code("SELLER30K")
                .name("Seller 30k off")
                .discountType("FIXED")
                .discountValue(BigDecimal.valueOf(30000))
                .status("ACTIVE")
                .build();

        when(promotionService.getAvailablePromotions(sellerId, "SHOP_ALL")).thenReturn(List.of(promo));

        mockMvc.perform(get("/api/v1/promotions/active")
                        .param("sellerId", sellerId.toString())
                        .param("scope", "SHOP_ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("SELLER30K"));
    }

    @Test
    @DisplayName("GET /api/v1/promotions with sellerId and scope returns filtered promotions")
    void getPromotions_withSellerIdAndScope_returnsFilteredList() throws Exception {
        java.util.UUID sellerId = java.util.UUID.randomUUID();
        PromotionResponse promo = PromotionResponse.builder()
                .id("promo-store")
                .code("STORE10")
                .name("Store 10% off")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(10))
                .status("ACTIVE")
                .build();

        when(promotionService.getAvailablePromotions(sellerId, "STORE")).thenReturn(List.of(promo));

        mockMvc.perform(get("/api/v1/promotions")
                        .param("sellerId", sellerId.toString())
                        .param("scope", "STORE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("STORE10"));
    }
}