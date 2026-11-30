package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductReviewTest {

    @Test
    @DisplayName("Khởi tạo đánh giá hợp lệ")
    void create_valid() {
        UUID orderId = UUID.randomUUID();
        UUID orderItemId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        ProductReview review = ProductReview.create(
                orderId, orderItemId, productId, skuId, sellerId, buyerId,
                5, "Hàng chuẩn, đóng gói cẩn thận", List.of("https://img.com/1.png")
        );

        assertThat(review).isNotNull();
        assertThat(review.getReviewId()).isNotNull();
        assertThat(review.getRating()).isEqualTo(5);
        assertThat(review.getComment()).isEqualTo("Hàng chuẩn, đóng gói cẩn thận");
        assertThat(review.getImageUrls()).containsExactly("https://img.com/1.png");
        assertThat(review.getCreatedAt()).isNotNull();
    }

    @Test
    @DisplayName("Ném lỗi khi rating nhỏ hơn 1 hoặc lớn hơn 5")
    void create_invalidRating() {
        UUID id = UUID.randomUUID();

        assertThatThrownBy(() -> ProductReview.create(id, id, id, id, id, id, 0, "Test", List.of()))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_INVALID_RATING);

        assertThatThrownBy(() -> ProductReview.create(id, id, id, id, id, id, 6, "Test", List.of()))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_INVALID_RATING);
    }

    @Test
    @DisplayName("Ném lỗi khi số lượng ảnh vượt quá 5")
    void create_tooManyImages() {
        UUID id = UUID.randomUUID();
        List<String> images = List.of("url1", "url2", "url3", "url4", "url5", "url6");

        assertThatThrownBy(() -> ProductReview.create(id, id, id, id, id, id, 4, "Test", images))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_TOO_MANY_IMAGES);
    }

    @Test
    @DisplayName("Ném lỗi khi comment vượt quá 2000 ký tự")
    void create_commentTooLong() {
        UUID id = UUID.randomUUID();
        String longComment = "a".repeat(2001);

        assertThatThrownBy(() -> ProductReview.create(id, id, id, id, id, id, 4, longComment, List.of()))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_COMMENT_TOO_LONG);
    }

    @Test
    @DisplayName("Ném lỗi khi chủ cửa hàng tự đánh giá sản phẩm của chính mình")
    void create_selfReviewForbidden() {
        UUID orderId = UUID.randomUUID();
        UUID orderItemId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();

        assertThatThrownBy(() -> ProductReview.create(
                orderId, orderItemId, productId, skuId, ownerId, ownerId,
                5, "Tự đánh giá", List.of()
        ))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_SELF_NOT_ALLOWED);
    }

    @Test
    @DisplayName("Người bán phản hồi đánh giá thành công")
    void replyBySeller_success() {
        UUID sellerId = UUID.randomUUID();
        ProductReview review = ProductReview.create(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                sellerId, UUID.randomUUID(), 5, "Sản phẩm tốt", List.of()
        );

        review.replyBySeller(sellerId, "Cảm ơn bạn đã ủng hộ shop!");

        assertThat(review.getSellerReply()).isEqualTo("Cảm ơn bạn đã ủng hộ shop!");
        assertThat(review.getSellerRepliedAt()).isNotNull();
    }

    @Test
    @DisplayName("Ném lỗi khi seller khác cố gắng phản hồi đánh giá")
    void replyBySeller_wrongSeller() {
        UUID sellerId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        ProductReview review = ProductReview.create(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                sellerId, UUID.randomUUID(), 5, "Sản phẩm tốt", List.of()
        );

        assertThatThrownBy(() -> review.replyBySeller(otherSellerId, "Cảm ơn bạn"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_NOT_SELLER_OWNER);
    }

    @Test
    @DisplayName("Ném lỗi khi nội dung phản hồi rỗng hoặc null")
    void replyBySeller_emptyReply() {
        UUID sellerId = UUID.randomUUID();
        ProductReview review = ProductReview.create(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                sellerId, UUID.randomUUID(), 5, "Sản phẩm tốt", List.of()
        );

        assertThatThrownBy(() -> review.replyBySeller(sellerId, ""))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_REPLY_EMPTY);

        assertThatThrownBy(() -> review.replyBySeller(sellerId, "   "))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_REPLY_EMPTY);

        assertThatThrownBy(() -> review.replyBySeller(sellerId, null))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_REPLY_EMPTY);
    }

    @Test
    @DisplayName("Ném lỗi khi nội dung phản hồi quá 2000 ký tự")
    void replyBySeller_replyTooLong() {
        UUID sellerId = UUID.randomUUID();
        ProductReview review = ProductReview.create(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                sellerId, UUID.randomUUID(), 5, "Sản phẩm tốt", List.of()
        );

        String tooLong = "b".repeat(2001);
        assertThatThrownBy(() -> review.replyBySeller(sellerId, tooLong))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_REPLY_TOO_LONG);
    }
}
