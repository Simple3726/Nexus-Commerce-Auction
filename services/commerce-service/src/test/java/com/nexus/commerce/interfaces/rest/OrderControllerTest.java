package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.EnsureAuctionOrderRequest;
import com.nexus.commerce.application.dto.request.RequestOrderRefundRequest;
import com.nexus.commerce.application.dto.response.OrderItemResponse;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.RefundOrderResponse;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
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
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(OrderController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class OrderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private OrderApplicationService orderApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("POST /api/v1/orders returns 401 Unauthorized when unauthenticated")
    void placeOrder_unauthenticated_returns401() throws Exception {
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), null, null, null, null);
        mockMvc.perform(post("/api/v1/orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 201 Created when authenticated as SELLER (sellers can buy)")
    void placeOrder_sellerRole_returns201() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-idemp", "{\"street\":\"123 Street\"}", "VNPAY", "Handle with care");
        OrderResponse expectedResponse = new OrderResponse(
                orderId, "ORD-20261103-A1B2", checkoutId, sellerId, "CART",
                OrderStatus.PENDING_PAYMENT, "VND",
                BigDecimal.valueOf(300000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(300000),
                "{\"street\":\"123 Street\"}", List.of(), null, null, null, null,
                Instant.now(), Instant.now()
        );

        when(orderApplicationService.placeOrder(eq(sellerId), any(CreateOrderRequest.class), any()))
                .thenReturn(expectedResponse);

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 403 Forbidden when authenticated as ADMIN")
    void placeOrder_adminRole_returns403() throws Exception {
        UUID adminId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), null, null, null, null);

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 201 Created and OrderResponse when authenticated as BUYER")
    void placeOrder_buyerRole_returns201() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-idemp", "{\"street\":\"123 Street\"}", "VNPAY", "Handle with care");

        OrderItemResponse item = new OrderItemResponse(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Hi-Fi Headphones", "SKU-AUDIO-1", "Matte Black", null,
                2, BigDecimal.valueOf(150000), BigDecimal.ZERO, BigDecimal.valueOf(300000)
        );

        OrderResponse expectedResponse = new OrderResponse(
                orderId, "ORD-20261103-A1B2", checkoutId, buyerId, "CART",
                OrderStatus.PENDING_PAYMENT, "VND",
                BigDecimal.valueOf(300000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(300000),
                "{\"street\":\"123 Street\"}", List.of(item), null, null, null, null,
                Instant.now(), Instant.now()
        );

        when(orderApplicationService.placeOrder(eq(buyerId), any(CreateOrderRequest.class), any()))
                .thenReturn(expectedResponse);

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderId").value(orderId.toString()))
                .andExpect(jsonPath("$.data.orderNumber").value("ORD-20261103-A1B2"))
                .andExpect(jsonPath("$.data.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.data.items[0].productName").value("Hi-Fi Headphones"))
                .andExpect(jsonPath("$.data.totalAmount").value(300000));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 400 Bad Request when checkoutId is null")
    void placeOrder_missingCheckoutId_returns400() throws Exception {
        UUID buyerId = UUID.randomUUID();
        String jsonWithoutCheckoutId = "{\"note\":\"test note\"}";

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonWithoutCheckoutId))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 404 Not Found when checkout session does not exist")
    void placeOrder_checkoutNotFound_returns404() throws Exception {
        UUID buyerId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), null, null, null, null);

        when(orderApplicationService.placeOrder(eq(buyerId), any(CreateOrderRequest.class), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND));

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CHECKOUT_NOT_FOUND"));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 400 Bad Request when checkout session has expired")
    void placeOrder_checkoutExpired_returns400() throws Exception {
        UUID buyerId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), null, null, null, null);

        when(orderApplicationService.placeOrder(eq(buyerId), any(CreateOrderRequest.class), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED));

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CHECKOUT_EXPIRED"));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 400 Bad Request when checkout session has already been completed")
    void placeOrder_checkoutAlreadyCompleted_returns400() throws Exception {
        UUID buyerId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), null, null, null, null);

        when(orderApplicationService.placeOrder(eq(buyerId), any(CreateOrderRequest.class), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED));

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CHECKOUT_ALREADY_COMPLETED"));
    }

    @Test
    @DisplayName("POST /api/v1/orders returns 409 Conflict when idempotency key conflicts")
    void placeOrder_idempotencyConflict_returns409() throws Exception {
        UUID buyerId = UUID.randomUUID();
        CreateOrderRequest request = new CreateOrderRequest(UUID.randomUUID(), "conflict-key", null, null, null);

        when(orderApplicationService.placeOrder(eq(buyerId), any(CreateOrderRequest.class), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT));

        mockMvc.perform(post("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_ORDER_IDEMPOTENCY_CONFLICT"));
    }

    @Test
    @DisplayName("GET /api/v1/orders returns orders when authenticated as SELLER")
    void getOrders_sellerRole_returnsList() throws Exception {
        UUID sellerId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                UUID.randomUUID(), "ORD-20261103-A1B3", UUID.randomUUID(), sellerId, "CART",
                OrderStatus.CONFIRMED, "VND",
                BigDecimal.valueOf(200000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(200000),
                "Address", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getBuyerOrders(eq(sellerId), any(), anyInt(), anyInt()))
                .thenReturn(List.of(expected));

        mockMvc.perform(get("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].orderNumber").value("ORD-20261103-A1B3"));
    }

    @Test
    @DisplayName("GET /api/v1/orders returns buyer orders")
    void getOrders_returnsList() throws Exception {
        UUID buyerId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                UUID.randomUUID(), "ORD-20261103-A1B2", UUID.randomUUID(), buyerId, "CART",
                OrderStatus.CONFIRMED, "VND",
                BigDecimal.valueOf(100000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(100000),
                "Address", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getBuyerOrders(eq(buyerId), any(), anyInt(), anyInt()))
                .thenReturn(List.of(expected));

        mockMvc.perform(get("/api/v1/orders")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].orderNumber").value("ORD-20261103-A1B2"));
    }

    @Test
    @DisplayName("GET /api/v1/orders/{orderId} returns order details")
    void getOrderDetail_returnsOrder() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-A1B2", UUID.randomUUID(), buyerId, "CART",
                OrderStatus.CONFIRMED, "VND",
                BigDecimal.valueOf(100000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(100000),
                "Address", List.of(), null, null, null, null, Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.getOrderDetail(eq(buyerId), anyString(), eq(orderId.toString())))
                .thenReturn(expected);

        mockMvc.perform(get("/api/v1/orders/" + orderId)
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderNumber").value("ORD-20261103-A1B2"));
    }

    @Test
    @DisplayName("PATCH /api/v1/orders/{orderId}/cancel cancels order successfully")
    void cancelOrder_returnsCancelledOrder() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderResponse expected = new OrderResponse(
                orderId, "ORD-20261103-A1B2", UUID.randomUUID(), buyerId, "CART",
                OrderStatus.CANCELLED, "VND",
                BigDecimal.valueOf(100000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(100000),
                "Address", List.of(), null, null, Instant.now(), "Changed my mind", Instant.now(), Instant.now(), null
        );

        when(orderApplicationService.cancelOrder(eq(buyerId), anyString(), eq(orderId.toString()), anyString()))
                .thenReturn(expected);

        mockMvc.perform(patch("/api/v1/orders/" + orderId + "/cancel")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Changed my mind\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    @Test
    @DisplayName("POST /api/v1/orders/{orderId}/refund requests refund and creates dispute successfully")
    void requestRefund_returnsRefundOrderResponse() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        RequestOrderRefundRequest request = new RequestOrderRefundRequest(
                "Hàng lỗi, không hoạt động",
                "Sản phẩm vỡ màn hình khi nhận",
                "NEXUS_ESCROW_WALLET",
                List.of(),
                null,
                List.of("https://res.cloudinary.com/demo/image/upload/sample.jpg")
        );
        RefundOrderResponse response = RefundOrderResponse.builder()
                .ticketId("DSP-REFUND-1234")
                .orderId(orderId)
                .orderNumber("ORD-20261103-A1B2")
                .status("REFUND_REQUESTED")
                .reason("Hàng lỗi, không hoạt động")
                .description("Sản phẩm vỡ màn hình khi nhận")
                .refundMethod("NEXUS_ESCROW_WALLET")
                .requestedAt(Instant.now())
                .message("Yêu cầu hoàn tiền đã được tiếp nhận và tạo tranh chấp đối soát.")
                .build();

        when(orderApplicationService.requestOrderRefund(eq(buyerId), eq(orderId.toString()), any(RequestOrderRefundRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/orders/" + orderId + "/refund")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketId").value("DSP-REFUND-1234"))
                .andExpect(jsonPath("$.data.status").value("REFUND_REQUESTED"));
    }

    @Test
    @DisplayName("POST /api/v1/orders/auction-settlement ensures and returns auction order with paymentUrl")
    void ensureAuctionOrder_returnsOrderResponse() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        EnsureAuctionOrderRequest req = new EnsureAuctionOrderRequest(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Wireless Noise Cancelling Earbuds", null, BigDecimal.valueOf(3600000), Instant.now().plus(Duration.ofHours(24))
        );
        OrderResponse expected = new OrderResponse(
                orderId, "ORD-AUC-20261117-0001", null, buyerId, "AUCTION",
                OrderStatus.PENDING_PAYMENT, "Chờ thanh toán", "VND",
                BigDecimal.valueOf(3600000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(3600000),
                null, null, null, null, null, false, List.of(), List.of(),
                Instant.now().plus(Duration.ofHours(24)), null, null, null, null,
                Instant.now(), Instant.now(), "https://sandbox.vnpayment.vn/pay?ref=auc", "VNPAY", auctionId
        );

        when(orderApplicationService.ensureAuctionOrder(eq(buyerId), any(EnsureAuctionOrderRequest.class), any()))
                .thenReturn(expected);

        mockMvc.perform(post("/api/v1/orders/auction-settlement")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderId").value(orderId.toString()))
                .andExpect(jsonPath("$.data.auctionId").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.paymentUrl").value("https://sandbox.vnpayment.vn/pay?ref=auc"));
    }
}