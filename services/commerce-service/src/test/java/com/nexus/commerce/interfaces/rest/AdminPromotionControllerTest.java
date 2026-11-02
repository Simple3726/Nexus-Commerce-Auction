package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminPromotionController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminPromotionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PromotionService promotionService;

    private PromotionResponse samplePromotion;
    private UUID promoId;

    @BeforeEach
    void setUp() {
        promoId = UUID.randomUUID();
        samplePromotion = PromotionResponse.builder()
                .id(promoId.toString())
                .code("SUMMER2026")
                .name("Summer Festival Extravaganza")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(20))
                .discountLabel("20% OFF")
                .minSpend("$80.00")
                .maxCap("$50.00")
                .limit(5000)
                .used(3420)
                .status("ACTIVE")
                .scope("GLOBAL")
                .targetAudience("All Verified Customers")
                .build();
    }

    @Test
    void getPromotions_returnsList() throws Exception {
        when(promotionService.getAllPromotions()).thenReturn(List.of(samplePromotion));

        mockMvc.perform(get("/api/v1/admin/promotions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].code").value("SUMMER2026"))
                .andExpect(jsonPath("$.data[0].name").value("Summer Festival Extravaganza"));
    }

    @Test
    void getPromotion_returnsDetail() throws Exception {
        when(promotionService.getPromotionById(promoId)).thenReturn(samplePromotion);

        mockMvc.perform(get("/api/v1/admin/promotions/{id}", promoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SUMMER2026"));
    }

    @Test
    void createPromotion_success() throws Exception {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("WINTER30")
                .name("Winter Holiday Special")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(30))
                .build();

        when(promotionService.createPromotion(any(CreatePromotionRequest.class))).thenReturn(samplePromotion);

        mockMvc.perform(post("/api/v1/admin/promotions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("SUMMER2026"));
    }

    @Test
    void deletePromotion_success() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/promotions/{id}", promoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(promotionService).deletePromotion(eq(promoId));
    }
}
