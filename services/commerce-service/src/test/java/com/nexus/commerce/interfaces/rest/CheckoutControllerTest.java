package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.request.ConfirmShippingRequest;
import com.nexus.commerce.application.dto.request.GetShippingOptionsRequest;
import com.nexus.commerce.application.dto.request.InitializeCheckoutRequest;
import com.nexus.commerce.application.dto.response.CheckoutItemResponse;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.dto.response.ShippingOptionResponse;
import com.nexus.commerce.application.service.CheckoutApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.CheckoutStatus;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(CheckoutController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class CheckoutControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private CheckoutApplicationService checkoutApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 401 Unauthorized when unauthenticated")
    void initialize_unauthenticated_returns401() throws Exception {
        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 200 OK when user has SELLER role (sellers can buy)")
    void initialize_sellerRole_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();

        CheckoutResponse response = CheckoutResponse.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .status(CheckoutStatus.STARTED)
                .expiresAt(Instant.now().plusSeconds(900))
                .currency("VND")
                .subtotal(BigDecimal.valueOf(250000))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .totalAmount(BigDecimal.valueOf(250000))
                .items(List.of())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 403 Forbidden when user has ADMIN role")
    void initialize_adminRole_returns403() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 200 OK with CheckoutResponse when authenticated as BUYER")
    void initialize_buyerRole_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();

        CheckoutResponse response = new CheckoutResponse(
                checkoutId,
                cartId,
                userId,
                CheckoutStatus.STARTED,
                Instant.now().plusSeconds(900),
                "VND",
                BigDecimal.valueOf(250000),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.valueOf(250000),
                List.of(new CheckoutItemResponse(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        "Vintage Camera",
                        "CAM-01",
                        "Black",
                        1,
                        BigDecimal.valueOf(250000),
                        BigDecimal.valueOf(250000)
                )),
                Instant.now(),
                Instant.now()
        );

        when(checkoutApplicationService.initializeCheckout(eq(userId), any())).thenReturn(response);

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(cartId, "idemp-key-abc");

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.checkoutId").value(checkoutId.toString()))
                .andExpect(jsonPath("$.data.cartId").value(cartId.toString()))
                .andExpect(jsonPath("$.data.userId").value(userId.toString()))
                .andExpect(jsonPath("$.data.status").value("STARTED"))
                .andExpect(jsonPath("$.data.subtotal").value(250000))
                .andExpect(jsonPath("$.data.totalAmount").value(250000))
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.items[0].productName").value("Vintage Camera"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize works with empty body for authenticated BUYER")
    void initialize_emptyBody_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();

        CheckoutResponse response = new CheckoutResponse(
                checkoutId,
                cartId,
                userId,
                CheckoutStatus.STARTED,
                Instant.now().plusSeconds(900),
                "VND",
                BigDecimal.valueOf(100000),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.valueOf(100000),
                List.of(),
                Instant.now(),
                Instant.now()
        );

        when(checkoutApplicationService.initializeCheckout(eq(userId), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.checkoutId").value(checkoutId.toString()));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 400 Bad Request when cart is empty")
    void initialize_cartEmpty_returns400() throws Exception {
        UUID userId = UUID.randomUUID();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CART_EMPTY));

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CART_EMPTY"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 404 Not Found when cart does not exist")
    void initialize_cartNotFound_returns404() throws Exception {
        UUID userId = UUID.randomUUID();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CART_NOT_FOUND));

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CART_NOT_FOUND"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 503 Service Unavailable when Catalog service is down")
    void initialize_catalogUnavailable_returns503() throws Exception {
        UUID userId = UUID.randomUUID();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_CATALOG_UNAVAILABLE"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 409 Conflict when idempotency key conflicts")
    void initialize_idempotencyConflict_returns409() throws Exception {
        UUID userId = UUID.randomUUID();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT));

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_ORDER_IDEMPOTENCY_CONFLICT"));
    }

    // ==========================================
    // Phase 4B.3: Shipping Options & Confirmation Endpoints
    // ==========================================

    @Test
    @DisplayName("POST /api/v1/checkout/{id}/shipping-options returns 200 OK for BUYER")
    void getShippingOptions_buyer_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();

        ShippingAddressDto addressDto = ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("123 Lê Lợi")
                .district("Quận 1")
                .city("Hồ Chí Minh")
                .build();

        GetShippingOptionsRequest request = new GetShippingOptionsRequest(addressDto);

        ShippingOptionResponse option = ShippingOptionResponse.builder()
                .quoteId("QUOTE-GHN-1")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .customerShippingFee(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .isDefault(true)
                .build();

        when(checkoutApplicationService.getShippingOptions(eq(userId), eq(checkoutId), any()))
                .thenReturn(List.of(option));

        mockMvc.perform(post("/api/v1/checkout/{checkoutId}/shipping-options", checkoutId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].quoteId").value("QUOTE-GHN-1"))
                .andExpect(jsonPath("$.data[0].carrierCode").value("GHN"))
                .andExpect(jsonPath("$.data[0].customerShippingFee").value(25000));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/{id}/shipping-options returns 403 Forbidden for ADMIN")
    void getShippingOptions_admin_returns403() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();

        ShippingAddressDto addressDto = ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("123 Lê Lợi")
                .district("Quận 1")
                .city("Hồ Chí Minh")
                .build();

        GetShippingOptionsRequest request = new GetShippingOptionsRequest(addressDto);

        mockMvc.perform(post("/api/v1/checkout/{checkoutId}/shipping-options", checkoutId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/{id}/confirm-shipping returns 200 OK for BUYER")
    void confirmShipping_buyer_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();

        ShippingAddressDto addressDto = ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("123 Lê Lợi")
                .district("Quận 1")
                .city("Hồ Chí Minh")
                .build();

        ConfirmShippingRequest request = new ConfirmShippingRequest(
                "QUOTE-GHN-1", "GHN", "STANDARD", addressDto
        );

        CheckoutResponse response = new CheckoutResponse(
                checkoutId,
                UUID.randomUUID(),
                userId,
                CheckoutStatus.CONFIRMED,
                Instant.now().plusSeconds(900),
                "VND",
                BigDecimal.valueOf(100000),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.valueOf(25000),
                BigDecimal.valueOf(125000),
                List.of(),
                Instant.now(),
                Instant.now()
        );

        when(checkoutApplicationService.confirmShipping(eq(userId), eq(checkoutId), any()))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/checkout/{checkoutId}/confirm-shipping", checkoutId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.shippingFee").value(25000))
                .andExpect(jsonPath("$.data.totalAmount").value(125000));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/{id}/confirm-shipping returns 400 Bad Request when quoteId is missing")
    void confirmShipping_missingQuoteId_returns400() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();

        ShippingAddressDto addressDto = ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("123 Lê Lợi")
                .district("Quận 1")
                .city("Hồ Chí Minh")
                .build();

        ConfirmShippingRequest request = new ConfirmShippingRequest(
                "", "GHN", "STANDARD", addressDto
        );

        mockMvc.perform(post("/api/v1/checkout/{checkoutId}/confirm-shipping", checkoutId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize forwards selective cartItemIds and returns 200 OK")
    void initialize_withSelectiveCartItemIds_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();
        UUID selectedItemId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();

        CheckoutResponse response = CheckoutResponse.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .status(CheckoutStatus.STARTED)
                .expiresAt(Instant.now().plusSeconds(900))
                .currency("VND")
                .subtotal(BigDecimal.valueOf(500000))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .totalAmount(BigDecimal.valueOf(500000))
                .items(List.of())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(checkoutApplicationService.initializeCheckout(
                eq(userId),
                eq(new InitializeCheckoutRequest(cartId, "idemp-sel", List.of(selectedItemId), true))
        )).thenReturn(response);

        String body = """
                {
                  "cartId": "%s",
                  "idempotencyKey": "idemp-sel",
                  "cartItemIds": ["%s"],
                  "selective": true
                }
                """.formatted(cartId, selectedItemId);

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.subtotal").value(500000));
    }

    @Test
    @DisplayName("POST /api/v1/checkout/initialize returns 400 Bad Request when NO_ITEMS_SELECTED")
    void initialize_noItemsSelected_returns400() throws Exception {
        UUID userId = UUID.randomUUID();
        when(checkoutApplicationService.initializeCheckout(eq(userId), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.NO_ITEMS_SELECTED));

        mockMvc.perform(post("/api/v1/checkout/initialize")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cartItemIds\": [], \"selective\": true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_NO_ITEMS_SELECTED"));
    }
}

