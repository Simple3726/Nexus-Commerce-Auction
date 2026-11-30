package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductReview {

    private UUID reviewId;
    private UUID orderId;
    private UUID orderItemId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;
    private UUID buyerId;
    private int rating;
    private String comment;

    @Builder.Default
    private List<String> imageUrls = new ArrayList<>();

    private Instant createdAt;
    private String sellerReply;
    private Instant sellerRepliedAt;

    public void replyBySeller(UUID actingSellerId, String replyText) {
        if (actingSellerId == null || !actingSellerId.equals(this.sellerId)) {
            throw new BusinessException(CommerceErrorCode.REVIEW_NOT_SELLER_OWNER);
        }
        if (replyText == null || replyText.trim().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.REVIEW_REPLY_EMPTY);
        }
        if (replyText.trim().length() > 2000) {
            throw new BusinessException(CommerceErrorCode.REVIEW_REPLY_TOO_LONG);
        }
        this.sellerReply = replyText.trim();
        this.sellerRepliedAt = Instant.now();
    }

    public static ProductReview create(UUID orderId, UUID orderItemId, UUID productId, UUID skuId,
                                      UUID sellerId, UUID buyerId, int rating, String comment,
                                      List<String> imageUrls) {
        if (rating < 1 || rating > 5) {
            throw new BusinessException(CommerceErrorCode.REVIEW_INVALID_RATING);
        }

        List<String> cleanedImages = imageUrls != null
                ? imageUrls.stream().filter(url -> url != null && !url.isBlank()).toList()
                : List.of();

        if (cleanedImages.size() > 5) {
            throw new BusinessException(CommerceErrorCode.REVIEW_TOO_MANY_IMAGES);
        }

        if (comment != null && comment.length() > 2000) {
            throw new BusinessException(CommerceErrorCode.REVIEW_COMMENT_TOO_LONG);
        }

        if (sellerId != null && sellerId.equals(buyerId)) {
            throw new BusinessException(CommerceErrorCode.REVIEW_SELF_NOT_ALLOWED);
        }

        return ProductReview.builder()
                .reviewId(UUID.randomUUID())
                .orderId(orderId)
                .orderItemId(orderItemId)
                .productId(productId)
                .skuId(skuId)
                .sellerId(sellerId)
                .buyerId(buyerId)
                .rating(rating)
                .comment(comment != null ? comment.trim() : null)
                .imageUrls(new ArrayList<>(cleanedImages))
                .createdAt(Instant.now())
                .build();
    }
}
