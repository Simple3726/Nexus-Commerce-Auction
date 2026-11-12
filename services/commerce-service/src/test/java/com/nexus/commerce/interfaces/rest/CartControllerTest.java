package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.dto.request.UpdateCartItemRequest;
import com.nexus.commerce.application.dto.response.AddToCartResponse;
import com.nexus.commerce.application.dto.response.CartItemResponse;
import com.nexus.commerce.application.dto.response.CartResponse;
import com.nexus.commerce.application.dto.response.UpdateCartItemResponse;
import com.nexus.commerce.application.service.CartApplicationService;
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

import java.time.Instant;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(CartController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class CartControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private CartApplicationService cartApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("GET /api/v1/cart returns 401 Unauthorized when not authenticated")
    void getCart_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/cart"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/v1/cart returns 200 OK when user is SELLER (sellers can buy)")
    void getCart_sellerRole_returns200() throws Exception {
        UUID userId = UUID.randomUUID();
        when(cartApplicationService.getCart(userId)).thenReturn(new CartResponse(List.of(), BigDecimal.ZERO, "VND"));
        mockMvc.perform(get("/api/v1/cart")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("GET /api/v1/cart returns 403 Forbidden when user is ADMIN")
    void getCart_adminRole_returns403() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/cart")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("GET /api/v1/cart returns 403 Forbidden when JWT has no role claim")
    void getCart_missingRole_returns403() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/cart")
                        .with(jwt().jwt(j -> j.subject(userId.toString())))) // no role claim
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("GET /api/v1/cart returns exact contract response when authenticated as BUYER")
    void getCart_authenticatedBuyer_returnsExactContract() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID cartItemId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();

        CartItemResponse item = new CartItemResponse(
                cartItemId, productId, 1, BigDecimal.valueOf(8500000), "VND"
        );
        CartResponse cartResponse = new CartResponse(
                List.of(item), BigDecimal.valueOf(8500000), "VND"
        );

        when(cartApplicationService.getCart(userId)).thenReturn(cartResponse);

        mockMvc.perform(get("/api/v1/cart")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].cart_item_id").value(cartItemId.toString()))
                .andExpect(jsonPath("$.data.items[0].product_id").value(productId.toString()))
                .andExpect(jsonPath("$.data.items[0].qty").value(1))
                .andExpect(jsonPath("$.data.items[0].price").value(8500000))
                .andExpect(jsonPath("$.data.items[0].currency").value("VND"))
                .andExpect(jsonPath("$.data.subtotal").value(8500000))
                .andExpect(jsonPath("$.data.currency").value("VND"));

        verify(cartApplicationService).getCart(userId);
    }

    @Test
    @DisplayName("POST /api/v1/cart/items returns exact contract with cart_count for BUYER")
    void addToCart_validRequest_returnsExactContract() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 1);

        when(cartApplicationService.addToCart(eq(userId), any(AddToCartRequest.class)))
                .thenReturn(new AddToCartResponse(1));

        mockMvc.perform(post("/api/v1/cart/items")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Item added to cart"))
                .andExpect(jsonPath("$.data.cart_count").value(1));

        verify(cartApplicationService).addToCart(eq(userId), any(AddToCartRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/cart/items returns 403 for ADMIN")
    void addToCart_admin_returns403() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 1);

        mockMvc.perform(post("/api/v1/cart/items")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));

        verify(cartApplicationService, never()).addToCart(any(), any());
    }

    @Test
    @DisplayName("POST /api/v1/cart/items returns 400 Bad Request on validation failure")
    void addToCart_invalidValidation_returns400() throws Exception {
        UUID userId = UUID.randomUUID();

        // 1. Missing product_id
        mockMvc.perform(post("/api/v1/cart/items")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"NX-AUD-8821","quantity":1}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        // 2. Blank sku
        mockMvc.perform(post("/api/v1/cart/items")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"product_id":"%s","sku":"","quantity":1}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // 3. quantity <= 0
        mockMvc.perform(post("/api/v1/cart/items")
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"product_id":"%s","sku":"NX-AUD-8821","quantity":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        verify(cartApplicationService, never()).addToCart(any(), any());
    }

    @Test
    @DisplayName("PATCH /api/v1/cart/items/{id} returns exact contract with updated subtotal for BUYER")
    void updateCartItem_validRequest_returnsExactContract() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID cartItemId = UUID.randomUUID();
        UpdateCartItemRequest request = new UpdateCartItemRequest(2);

        when(cartApplicationService.updateCartItem(eq(userId), eq(cartItemId), any(UpdateCartItemRequest.class)))
                .thenReturn(new UpdateCartItemResponse(BigDecimal.valueOf(17000000)));

        mockMvc.perform(patch("/api/v1/cart/items/{id}", cartItemId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Cart item updated"))
                .andExpect(jsonPath("$.data.subtotal").value(17000000));

        verify(cartApplicationService).updateCartItem(eq(userId), eq(cartItemId), any(UpdateCartItemRequest.class));
    }

    @Test
    @DisplayName("PATCH /api/v1/cart/items/{id} returns 400 when quantity <= 0")
    void updateCartItem_invalidQuantity_returns400() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID cartItemId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/cart/items/{id}", cartItemId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"quantity":0}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        verify(cartApplicationService, never()).updateCartItem(any(), any(), any());
    }

    @Test
    @DisplayName("DELETE /api/v1/cart/items/{id} returns exact contract for BUYER")
    void removeCartItem_validRequest_returnsExactContract() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID cartItemId = UUID.randomUUID();

        doNothing().when(cartApplicationService).removeCartItem(userId, cartItemId);

        mockMvc.perform(delete("/api/v1/cart/items/{id}", cartItemId)
                        .with(jwt().jwt(j -> j.subject(userId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Item removed from cart"));

        verify(cartApplicationService).removeCartItem(userId, cartItemId);
    }
}
