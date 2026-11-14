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
}
