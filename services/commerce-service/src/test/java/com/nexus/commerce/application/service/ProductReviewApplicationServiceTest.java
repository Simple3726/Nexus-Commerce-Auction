package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.CreateReviewRequest;
import com.nexus.commerce.application.dto.request.ReplyReviewRequest;
import com.nexus.commerce.application.dto.response.ProductReviewListResponse;
import com.nexus.commerce.application.dto.response.ProductReviewResponse;
import com.nexus.commerce.application.dto.response.ProductReviewSummaryResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.ProductReview;
import com.nexus.commerce.domain.model.ProductReviewSummary;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.ProductReviewRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductReviewApplicationServiceTest {

    @Mock
    private ProductReviewRepository reviewRepository;

    @Mock
    private OrderItemRepository orderItemRepository;

    @Mock
    private OrderRepository orderRepository;

    @InjectMocks
    private ProductReviewApplicationService reviewService;

    private UUID buyerId;
    private UUID orderId;
    private UUID orderItemId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        orderId = UUID.randomUUID();
        orderItemId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Tạo đánh giá thành công khi đơn hàng đã giao (DELIVERED) và đúng người mua")
    void createReview_success() {
        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .orderId(orderId)
                .productId(productId)
                .skuId(skuId)
                .sellerId(sellerId)
                .productName("Sản phẩm mẫu")
                .variantName("Đen / L")
                .quantity(1)
                .unitPrice(BigDecimal.valueOf(100_000))
                .subtotal(BigDecimal.valueOf(100_000))
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .userId(buyerId)
                .status(OrderStatus.DELIVERED)
                .build();

        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(reviewRepository.existsByOrderItemId(orderItemId)).thenReturn(false);
        when(reviewRepository.save(any(ProductReview.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CreateReviewRequest request = new CreateReviewRequest(
                orderItemId,
                5,
                "Sản phẩm rất tốt, giao nhanh!",
                List.of("https://cdn.example.com/img1.jpg")
        );

        ProductReviewResponse response = reviewService.createReview(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.rating()).isEqualTo(5);
        assertThat(response.comment()).isEqualTo("Sản phẩm rất tốt, giao nhanh!");
        assertThat(response.productName()).isEqualTo("Sản phẩm mẫu");
        assertThat(response.variantName()).isEqualTo("Đen / L");
        assertThat(response.orderItemId()).isEqualTo(orderItemId);
        assertThat(response.productId()).isEqualTo(productId);
        assertThat(response.buyerId()).isEqualTo(buyerId);

        verify(reviewRepository, times(1)).save(any(ProductReview.class));
    }

    @Test
    @DisplayName("Tạo đánh giá thất bại khi không tìm thấy OrderItem")
    void createReview_orderItemNotFound() {
        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.empty());

        CreateReviewRequest request = new CreateReviewRequest(orderItemId, 5, "Good", List.of());

        assertThatThrownBy(() -> reviewService.createReview(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_ORDER_ITEM_NOT_FOUND);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Tạo đánh giá thất bại khi người mua không phải chủ đơn hàng")
    void createReview_notOwner() {
        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .orderId(orderId)
                .productId(productId)
                .build();

        UUID anotherUser = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .userId(anotherUser)
                .status(OrderStatus.DELIVERED)
                .build();

        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        CreateReviewRequest request = new CreateReviewRequest(orderItemId, 5, "Good", List.of());

        assertThatThrownBy(() -> reviewService.createReview(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_NOT_OWNER);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Tạo đánh giá thất bại khi đơn hàng chưa giao thành công")
    void createReview_notDelivered() {
        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .orderId(orderId)
                .productId(productId)
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .userId(buyerId)
                .status(OrderStatus.SHIPPED)
                .build();

        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        CreateReviewRequest request = new CreateReviewRequest(orderItemId, 5, "Good", List.of());

        assertThatThrownBy(() -> reviewService.createReview(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_ORDER_NOT_DELIVERED);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Tạo đánh giá thất bại khi sản phẩm đã được đánh giá trước đó")
    void createReview_alreadyExists() {
        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .orderId(orderId)
                .productId(productId)
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .userId(buyerId)
                .status(OrderStatus.DELIVERED)
                .build();

        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(reviewRepository.existsByOrderItemId(orderItemId)).thenReturn(true);

        CreateReviewRequest request = new CreateReviewRequest(orderItemId, 5, "Good", List.of());

        assertThatThrownBy(() -> reviewService.createReview(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_ALREADY_EXISTS);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Lấy danh sách đánh giá theo sản phẩm có phân trang")
    void getProductReviews_success() {
        ProductReview review = ProductReview.builder()
                .reviewId(UUID.randomUUID())
                .orderId(orderId)
                .orderItemId(orderItemId)
                .productId(productId)
                .buyerId(buyerId)
                .rating(5)
                .comment("Tuyệt vời")
                .createdAt(Instant.now())
                .build();

        when(reviewRepository.findByProductId(productId, null, 1, 10)).thenReturn(List.of(review));
        when(reviewRepository.countByProductId(productId, null)).thenReturn(1L);

        ProductReviewListResponse response = reviewService.getProductReviews(productId, null, 1, 10);

        assertThat(response.getItems()).hasSize(1);
        assertThat(response.getPagination().getTotal()).isEqualTo(1L);
        assertThat(response.getItems().get(0).rating()).isEqualTo(5);
    }

    @Test
    @DisplayName("Lấy tổng hợp đánh giá sản phẩm thành công")
    void getProductReviewSummary_success() {
        ProductReviewSummary summary = ProductReviewSummary.builder()
                .productId(productId)
                .averageRating(4.8)
                .totalReviews(20)
                .ratingDistribution(Map.of(5, 16L, 4, 4L, 3, 0L, 2, 0L, 1, 0L))
                .build();

        when(reviewRepository.getSummaryByProductId(productId)).thenReturn(summary);

        ProductReviewSummaryResponse response = reviewService.getProductReviewSummary(productId);

        assertThat(response).isNotNull();
        assertThat(response.averageRating()).isEqualTo(4.8);
        assertThat(response.totalReviews()).isEqualTo(20L);
        assertThat(response.ratingDistribution().get(5)).isEqualTo(16L);
    }

    @Test
    @DisplayName("Lấy danh sách đánh giá của buyer hiện tại thành công")
    void getMyReviews_success() {
        ProductReview review = ProductReview.builder()
                .reviewId(UUID.randomUUID())
                .orderId(orderId)
                .orderItemId(orderItemId)
                .productId(productId)
                .buyerId(buyerId)
                .rating(4)
                .comment("Khá ổn")
                .createdAt(Instant.now())
                .build();

        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .productName("Sản phẩm của tôi")
                .variantName("Size M")
                .build();

        when(reviewRepository.findByBuyerId(buyerId, 1, 10)).thenReturn(List.of(review));
        when(reviewRepository.countByBuyerId(buyerId)).thenReturn(1L);
        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));

        ProductReviewListResponse response = reviewService.getMyReviews(buyerId, 1, 10);

        assertThat(response.getItems()).hasSize(1);
        assertThat(response.getItems().get(0).productName()).isEqualTo("Sản phẩm của tôi");
        assertThat(response.getItems().get(0).variantName()).isEqualTo("Size M");
    }

    @Test
    @DisplayName("Người bán phản hồi đánh giá thành công")
    void replyToReview_success() {
        UUID reviewId = UUID.randomUUID();
        ProductReview review = ProductReview.builder()
                .reviewId(reviewId)
                .orderId(orderId)
                .orderItemId(orderItemId)
                .productId(productId)
                .sellerId(sellerId)
                .buyerId(buyerId)
                .rating(5)
                .comment("Hàng rất đẹp")
                .createdAt(Instant.now())
                .build();

        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .productName("Áo thun")
                .variantName("Đen")
                .build();

        when(reviewRepository.findById(reviewId)).thenReturn(Optional.of(review));
        when(reviewRepository.save(any(ProductReview.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));

        ReplyReviewRequest request = new ReplyReviewRequest("Dạ cảm ơn bạn nhiều!");
        ProductReviewResponse response = reviewService.replyToReview(sellerId, reviewId, request);

        assertThat(response).isNotNull();
        assertThat(response.reviewId()).isEqualTo(reviewId);
        assertThat(response.sellerReply()).isEqualTo("Dạ cảm ơn bạn nhiều!");
        assertThat(response.sellerRepliedAt()).isNotNull();
        assertThat(response.productName()).isEqualTo("Áo thun");
        assertThat(response.variantName()).isEqualTo("Đen");

        verify(reviewRepository, times(1)).save(review);
    }

    @Test
    @DisplayName("Ném lỗi khi sellerId là null")
    void replyToReview_unauthenticated() {
        UUID reviewId = UUID.randomUUID();
        ReplyReviewRequest request = new ReplyReviewRequest("Cảm ơn bạn");

        assertThatThrownBy(() -> reviewService.replyToReview(null, reviewId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.FORBIDDEN_SELLER_ONLY);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Ném lỗi khi không tìm thấy review")
    void replyToReview_reviewNotFound() {
        UUID reviewId = UUID.randomUUID();
        when(reviewRepository.findById(reviewId)).thenReturn(Optional.empty());

        ReplyReviewRequest request = new ReplyReviewRequest("Cảm ơn bạn");

        assertThatThrownBy(() -> reviewService.replyToReview(sellerId, reviewId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_NOT_FOUND);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Ném lỗi khi seller không phải chủ sở hữu của sản phẩm trong review")
    void replyToReview_notSellerOwner() {
        UUID reviewId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        ProductReview review = ProductReview.builder()
                .reviewId(reviewId)
                .orderId(orderId)
                .orderItemId(orderItemId)
                .productId(productId)
                .sellerId(sellerId)
                .buyerId(buyerId)
                .rating(5)
                .comment("Hàng rất đẹp")
                .createdAt(Instant.now())
                .build();

        when(reviewRepository.findById(reviewId)).thenReturn(Optional.of(review));

        ReplyReviewRequest request = new ReplyReviewRequest("Cảm ơn bạn");

        assertThatThrownBy(() -> reviewService.replyToReview(otherSellerId, reviewId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_NOT_SELLER_OWNER);

        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("Chặn người bán tự đánh giá sản phẩm của chính mình")
    void createReview_sellerSelfReviewForbidden() {
        OrderItem orderItem = OrderItem.builder()
                .orderItemId(orderItemId)
                .orderId(orderId)
                .productId(productId)
                .skuId(skuId)
                .sellerId(sellerId)
                .productName("Sản phẩm tự bán")
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .userId(sellerId)
                .status(OrderStatus.DELIVERED)
                .build();

        when(orderItemRepository.findById(orderItemId)).thenReturn(Optional.of(orderItem));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        CreateReviewRequest request = new CreateReviewRequest(orderItemId, 5, "Tự đánh giá", List.of());

        assertThatThrownBy(() -> reviewService.createReview(sellerId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.REVIEW_NOT_OWNER);

        verify(reviewRepository, never()).save(any());
    }
}
