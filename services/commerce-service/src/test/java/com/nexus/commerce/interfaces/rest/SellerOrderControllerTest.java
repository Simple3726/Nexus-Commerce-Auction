package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.UpdateOrderStatusRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.service.OrderAnalyticsApplicationService;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SellerOrderController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SellerOrderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private OrderApplicationService orderApplicationService;

    @MockBean
    private OrderAnalyticsApplicationService orderAnalyticsApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("GET /api/v1/seller/orders returns seller orders")
    void getSellerOrders_returnsList() throws Exception {
        UUID sellerId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                UUID.randomUUID(), "ORD-20261103-S001", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.PROCESSING, "VND",
                BigDecimal.valueOf(250000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(250000),
                "HCM", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getSellerOrders(eq(sellerId), any(), anyInt(), anyInt()))
                .thenReturn(List.of(expected));

        mockMvc.perform(get("/api/v1/seller/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].orderNumber").value("ORD-20261103-S001"));
    }

    @Test
    @DisplayName("GET /api/v1/seller/orders/{orderId} returns seller order detail")
    void getSellerOrderDetail_returnsDetail() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-S001", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.PROCESSING, "VND",
                BigDecimal.valueOf(250000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(250000),
                "HCM", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getOrderDetail(eq(sellerId), eq("SELLER"), eq(orderId.toString())))
                .thenReturn(expected);

        mockMvc.perform(get("/api/v1/seller/orders/" + orderId)
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderNumber").value("ORD-20261103-S001"));
    }

    @Test
    @DisplayName("PATCH /api/v1/seller/orders/{orderId}/status updates status")
    void updateSellerOrderStatus_success() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UpdateOrderStatusRequest request = new UpdateOrderStatusRequest("SHIPPED", "Handed over to carrier");

        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-S001", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.SHIPPED, "VND",
                BigDecimal.valueOf(250000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(250000),
                "HCM", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.updateSellerOrderStatus(eq(sellerId), eq(orderId.toString()), eq("SHIPPED"), anyString()))
                .thenReturn(expected);

        mockMvc.perform(patch("/api/v1/seller/orders/" + orderId + "/status")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("SHIPPED"));
    }
}