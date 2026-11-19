package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProductReviewResponse(
        UUID reviewId,
        UUID orderId,
        UUID orderItemId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        UUID buyerId,
        int rating,
        String comment,
        List<String> imageUrls,
        Instant createdAt,
        String productName,
        String variantName,
        String sellerReply,
        Instant sellerRepliedAt
) {}
