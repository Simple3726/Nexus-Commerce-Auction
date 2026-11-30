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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProductReviewApplicationService {

    private final ProductReviewRepository reviewRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderRepository orderRepository;

    @Transactional
    public ProductReviewResponse createReview(UUID buyerId, CreateReviewRequest request) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }

        OrderItem orderItem = orderItemRepository.findById(request.orderItemId())
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.REVIEW_ORDER_ITEM_NOT_FOUND));

        Order order = orderRepository.findById(orderItem.getOrderId())
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND));

        if (!buyerId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.REVIEW_NOT_OWNER);
        }

        if (orderItem.getSellerId() != null && buyerId.equals(orderItem.getSellerId())) {
            throw new BusinessException(
                    CommerceErrorCode.REVIEW_NOT_OWNER,
                    "Người bán không được tự đánh giá sản phẩm của chính mình"
            );
        }

        if (order.getStatus() != OrderStatus.DELIVERED) {
            throw new BusinessException(CommerceErrorCode.REVIEW_ORDER_NOT_DELIVERED);
        }

        if (reviewRepository.existsByOrderItemId(orderItem.getOrderItemId())) {
            throw new BusinessException(CommerceErrorCode.REVIEW_ALREADY_EXISTS);
        }

        ProductReview review = ProductReview.create(
                order.getOrderId(),
                orderItem.getOrderItemId(),
                orderItem.getProductId(),
                orderItem.getSkuId(),
                orderItem.getSellerId(),
                buyerId,
                request.rating(),
                request.comment(),
                request.imageUrls()
        );

        ProductReview saved = reviewRepository.save(review);
        log.info("Product review created: reviewId={}, productId={}, buyerId={}",
                saved.getReviewId(), saved.getProductId(), saved.getBuyerId());

        return toResponse(saved, orderItem.getProductName(), orderItem.getVariantName());
    }

    @Transactional(readOnly = true)
    public ProductReviewListResponse getProductReviews(UUID productId, Integer rating, int page, int size) {
        int currentPage = Math.max(1, page);
        int pageSize = Math.max(1, Math.min(size, 100));

        List<ProductReview> reviews = reviewRepository.findByProductId(productId, rating, currentPage, pageSize);
        long total = reviewRepository.countByProductId(productId, rating);
        int totalPages = (int) Math.ceil((double) total / pageSize);

        List<ProductReviewResponse> items = reviews.stream()
                .map(r -> toResponse(r, null, null))
                .toList();

        return ProductReviewListResponse.builder()
                .items(items)
                .pagination(ProductReviewListResponse.PaginationDto.builder()
                        .page(currentPage)
                        .limit(pageSize)
                        .total(total)
                        .totalPages(totalPages)
                        .build())
                .build();
    }

    @Transactional(readOnly = true)
    public ProductReviewSummaryResponse getProductReviewSummary(UUID productId) {
        return toSummaryResponse(reviewRepository.getSummaryByProductId(productId));
    }

    @Transactional(readOnly = true)
    public ProductReviewSummaryResponse getSellerReviewSummary(UUID sellerId) {
        return toSummaryResponse(reviewRepository.getSummaryBySellerId(sellerId));
    }

    @Transactional(readOnly = true)
    public List<ProductReviewSummaryResponse> getProductReviewSummariesBatch(List<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return List.of();
        }
        List<UUID> limited = productIds.stream().distinct().limit(100).toList();
        return reviewRepository.getSummariesByProductIds(limited).stream()
                .map(this::toSummaryResponse)
                .toList();
    }

    private ProductReviewSummaryResponse toSummaryResponse(ProductReviewSummary summary) {
        return ProductReviewSummaryResponse.builder()
                .productId(summary.getProductId())
                .averageRating(summary.getAverageRating())
                .totalReviews(summary.getTotalReviews())
                .ratingDistribution(summary.getRatingDistribution())
                .build();
    }

    @Transactional(readOnly = true)
    public ProductReviewListResponse getMyReviews(UUID buyerId, int page, int size) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }

        int currentPage = Math.max(1, page);
        int pageSize = Math.max(1, Math.min(size, 100));

        List<ProductReview> reviews = reviewRepository.findByBuyerId(buyerId, currentPage, pageSize);
        long total = reviewRepository.countByBuyerId(buyerId);
        int totalPages = (int) Math.ceil((double) total / pageSize);

        List<ProductReviewResponse> items = reviews.stream()
                .map(r -> {
                    Optional<OrderItem> itemOpt = orderItemRepository.findById(r.getOrderItemId());
                    String productName = itemOpt.map(OrderItem::getProductName).orElse(null);
                    String variantName = itemOpt.map(OrderItem::getVariantName).orElse(null);
                    return toResponse(r, productName, variantName);
                })
                .toList();

        return ProductReviewListResponse.builder()
                .items(items)
                .pagination(ProductReviewListResponse.PaginationDto.builder()
                        .page(currentPage)
                        .limit(pageSize)
                        .total(total)
                        .totalPages(totalPages)
                        .build())
                .build();
    }

    @Transactional
    public ProductReviewResponse replyToReview(UUID sellerId, UUID reviewId, ReplyReviewRequest request) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_SELLER_ONLY, "Authentication is required");
        }

        ProductReview review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.REVIEW_NOT_FOUND));

        review.replyBySeller(sellerId, request.reply());

        ProductReview saved = reviewRepository.save(review);
        log.info("Product review replied: reviewId={}, sellerId={}", saved.getReviewId(), sellerId);

        Optional<OrderItem> itemOpt = orderItemRepository.findById(saved.getOrderItemId());
        String productName = itemOpt.map(OrderItem::getProductName).orElse(null);
        String variantName = itemOpt.map(OrderItem::getVariantName).orElse(null);

        return toResponse(saved, productName, variantName);
    }

    private ProductReviewResponse toResponse(ProductReview domain, String productName, String variantName) {
        return ProductReviewResponse.builder()
                .reviewId(domain.getReviewId())
                .orderId(domain.getOrderId())
                .orderItemId(domain.getOrderItemId())
                .productId(domain.getProductId())
                .skuId(domain.getSkuId())
                .sellerId(domain.getSellerId())
                .buyerId(domain.getBuyerId())
                .rating(domain.getRating())
                .comment(domain.getComment())
                .imageUrls(domain.getImageUrls())
                .createdAt(domain.getCreatedAt())
                .productName(productName)
                .variantName(variantName)
                .sellerReply(domain.getSellerReply())
                .sellerRepliedAt(domain.getSellerRepliedAt())
                .build();
    }
}
