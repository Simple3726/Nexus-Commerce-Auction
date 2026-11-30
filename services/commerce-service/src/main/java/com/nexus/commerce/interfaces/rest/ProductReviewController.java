package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.CreateReviewRequest;
import com.nexus.commerce.application.dto.request.ReplyReviewRequest;
import com.nexus.commerce.application.dto.response.ProductReviewListResponse;
import com.nexus.commerce.application.dto.response.ProductReviewResponse;
import com.nexus.commerce.application.dto.response.ProductReviewSummaryResponse;
import com.nexus.commerce.application.service.ProductReviewApplicationService;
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
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Product Review Management", description = "APIs for creating and viewing product reviews")
public class ProductReviewController {

    private final ProductReviewApplicationService reviewApplicationService;

    @PostMapping("/api/v1/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit product review", description = "Buyer or Seller (purchasing from another seller) submits a review for an order item of a delivered order")
    public ApiResponse<ProductReviewResponse> createReview(
            @Valid @RequestBody CreateReviewRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyerOrSeller(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        ProductReviewResponse response = reviewApplicationService.createReview(buyerId, request);
        return ApiResponse.ok("Đánh giá sản phẩm thành công", response, traceId());
    }

    @GetMapping("/api/v1/reviews/me")
    @Operation(summary = "Get my reviews", description = "Get list of reviews submitted by the current user")
    public ApiResponse<ProductReviewListResponse> getMyReviews(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyerOrSeller(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        ProductReviewListResponse response = reviewApplicationService.getMyReviews(buyerId, page, limit);
        return ApiResponse.ok(response, traceId());
    }

    @GetMapping("/api/v1/products/{productId}/reviews")
    @Operation(summary = "Get product reviews", description = "Public API to view reviews for a product with pagination and rating filter")
    public ApiResponse<ProductReviewListResponse> getProductReviews(
            @PathVariable UUID productId,
            @RequestParam(required = false) Integer rating,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit
    ) {
        ProductReviewListResponse response = reviewApplicationService.getProductReviews(productId, rating, page, limit);
        return ApiResponse.ok(response, traceId());
    }

    @GetMapping("/api/v1/products/{productId}/reviews/summary")
    @Operation(summary = "Get product reviews summary", description = "Public API to view aggregate ratings and star distribution for a product")
    public ApiResponse<ProductReviewSummaryResponse> getProductReviewSummary(
            @PathVariable UUID productId
    ) {
        ProductReviewSummaryResponse response = reviewApplicationService.getProductReviewSummary(productId);
        return ApiResponse.ok(response, traceId());
    }

    @GetMapping("/api/v1/reviews/sellers/{sellerId}/summary")
    @Operation(summary = "Get seller store reviews summary", description = "Public API to view aggregate ratings across all products of a seller in a single query")
    public ApiResponse<ProductReviewSummaryResponse> getSellerReviewSummary(
            @PathVariable UUID sellerId
    ) {
        ProductReviewSummaryResponse response = reviewApplicationService.getSellerReviewSummary(sellerId);
        return ApiResponse.ok(response, traceId());
    }

    @GetMapping("/api/v1/reviews/summary/batch")
    @Operation(summary = "Batch get product reviews summary", description = "Public API to fetch aggregate ratings for multiple products in a single query")
    public ApiResponse<List<ProductReviewSummaryResponse>> getProductReviewSummariesBatch(
            @RequestParam(name = "productIds", required = false) List<UUID> productIds
    ) {
        List<ProductReviewSummaryResponse> response = reviewApplicationService.getProductReviewSummariesBatch(productIds);
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping("/api/v1/reviews/{reviewId}/reply")
    @Operation(summary = "Reply to product review", description = "Seller replies to a buyer's review for their product")
    public ApiResponse<ProductReviewResponse> replyToReview(
            @PathVariable UUID reviewId,
            @Valid @RequestBody ReplyReviewRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireSeller(auth, headerRole);
        UUID sellerId = resolveSellerId(auth, headerUserId);
        ProductReviewResponse response = reviewApplicationService.replyToReview(sellerId, reviewId, request);
        return ApiResponse.ok("Phản hồi đánh giá thành công", response, traceId());
    }

    private void requireBuyerOrSeller(Authentication auth, String headerRole) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            if (!CurrentUser.isBuyer(auth) && !CurrentUser.isSeller(auth)) {
                throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                        "Only BUYER or SELLER role is authorized for review operations");
            }
            return;
        }
        if (headerRole != null && !headerRole.isBlank()) {
            String normalized = headerRole.trim();
            if (!"BUYER".equalsIgnoreCase(normalized) && !"SELLER".equalsIgnoreCase(normalized)) {
                throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                        "Only BUYER or SELLER role is authorized for review operations");
            }
        }
    }

    private UUID resolveUserId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (auth != null && (CurrentUser.isBuyer(auth) || CurrentUser.isSeller(auth))) {
            return CurrentUser.id(auth);
        }
        throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                "Authentication required for review operations");
    }

    private void requireSeller(Authentication auth, String headerRole) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            if (!CurrentUser.isSeller(auth)) {
                throw new BusinessException(CommerceErrorCode.FORBIDDEN_SELLER_ONLY,
                        "Only SELLER role is authorized for review replies");
            }
            return;
        }
        if (headerRole != null && !headerRole.isBlank() && !"SELLER".equalsIgnoreCase(headerRole.trim())) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_SELLER_ONLY,
                    "Only SELLER role is authorized for review replies");
        }
    }

    private UUID resolveSellerId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (auth != null && CurrentUser.isSeller(auth)) {
            return CurrentUser.id(auth);
        }
        throw new BusinessException(CommerceErrorCode.FORBIDDEN_SELLER_ONLY,
                "Authentication required for seller review reply operations");
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
