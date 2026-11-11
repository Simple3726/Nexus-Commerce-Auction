package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.dto.request.UpdateCartItemRequest;
import com.nexus.commerce.application.dto.response.AddToCartResponse;
import com.nexus.commerce.application.dto.response.CartResponse;
import com.nexus.commerce.application.dto.response.UpdateCartItemResponse;
import com.nexus.commerce.application.service.CartApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/cart")
@RequiredArgsConstructor
@Tag(name = "Cart Management", description = "APIs for managing the authenticated buyer's cart")
public class CartController {

    private final CartApplicationService cartApplicationService;

    @GetMapping
    @Operation(summary = "Get current cart", description = "Retrieve current authenticated Buyer's active cart")
    public ApiResponse<CartResponse> getCart(Authentication auth) {
        requireBuyer(auth);
        UUID userId = CurrentUser.id(auth);
        CartResponse response = cartApplicationService.getCart(userId);
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping("/items")
    @Operation(summary = "Add item to cart", description = "Add product variant to cart and return updated cart count")
    public ApiResponse<AddToCartResponse> addToCart(
            @Valid @RequestBody AddToCartRequest request,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID userId = CurrentUser.id(auth);
        AddToCartResponse response = cartApplicationService.addToCart(userId, request);
        return ApiResponse.ok("Item added to cart", response, traceId());
    }

    @PatchMapping("/items/{id}")
    @Operation(summary = "Update cart item quantity", description = "Update the quantity of a cart item")
    public ApiResponse<UpdateCartItemResponse> updateCartItem(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdateCartItemRequest request,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID userId = CurrentUser.id(auth);
        UpdateCartItemResponse response = cartApplicationService.updateCartItem(userId, id, request);
        return ApiResponse.ok("Cart item updated", response, traceId());
    }

    @DeleteMapping("/items/{id}")
    @Operation(summary = "Remove item from cart", description = "Remove an item from active cart")
    public ApiResponse<Void> removeCartItem(
            @PathVariable("id") UUID id,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID userId = CurrentUser.id(auth);
        cartApplicationService.removeCartItem(userId, id);
        return ApiResponse.okMsg("Item removed from cart", traceId());
    }

    private void requireBuyer(Authentication auth) {
        if (auth == null || !CurrentUser.canBuy(auth)) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                    "Only BUYER or SELLER role is authorized for cart operations");
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
