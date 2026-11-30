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

@WebMvcTest(AdminOrderController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminOrderControllerTest {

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
    void auctionOrderReferenceRequiresAdminAndCanReturnPendingPaymentOrder() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        String endpoint = "/api/v1/admin/orders/by-auction/" + auctionId;
        when(orderApplicationService.getAuctionOrderReference(auctionId))
                .thenReturn(new OrderApplicationService.AuctionOrderReference(orderId, "ORD-AUC-01", OrderStatus.PENDING_PAYMENT));

        mockMvc.perform(get(endpoint).with(jwt().jwt(builder -> builder.claim("role", "SELLER"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(endpoint).with(jwt().jwt(builder -> builder.claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(orderId.toString()))
                .andExpect(jsonPath("$.data.status").value("PENDING_PAYMENT"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/orders returns platform orders")
    void getAdminOrders_returnsList() throws Exception {
        UUID adminId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                UUID.randomUUID(), "ORD-20261103-ADM1", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.DELIVERED, "VND",
                BigDecimal.valueOf(500000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(500000),
                "Da Nang", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getAdminOrders(any(), anyInt(), anyInt()))
                .thenReturn(List.of(expected));

        mockMvc.perform(get("/api/v1/admin/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].orderNumber").value("ORD-20261103-ADM1"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/orders/{orderId} returns admin order detail")
    void getAdminOrderDetail_returnsDetail() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-ADM1", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.DELIVERED, "VND",
                BigDecimal.valueOf(500000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(500000),
                "Da Nang", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getOrderDetail(eq(adminId), eq("ADMIN"), eq(orderId.toString())))
                .thenReturn(expected);

        mockMvc.perform(get("/api/v1/admin/orders/" + orderId)
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderNumber").value("ORD-20261103-ADM1"));
    }

    @Test
    @DisplayName("PATCH /api/v1/admin/orders/{orderId}/status updates status")
    void updateAdminOrderStatus_success() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UpdateOrderStatusRequest request = new UpdateOrderStatusRequest("REFUNDED", "Customer dispute resolved in buyer favor");

        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-ADM1", UUID.randomUUID(), UUID.randomUUID(), "CART",
                OrderStatus.REFUNDED, "VND",
                BigDecimal.valueOf(500000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(500000),
                "Da Nang", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.updateAdminOrderStatus(eq(adminId), eq(orderId.toString()), eq("REFUNDED"), anyString(), any()))
                .thenReturn(expected);

        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("REFUNDED"));
    }
}
