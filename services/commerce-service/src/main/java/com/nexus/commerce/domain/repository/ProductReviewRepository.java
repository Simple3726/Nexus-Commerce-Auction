package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.ProductReview;
import com.nexus.commerce.domain.model.ProductReviewSummary;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductReviewRepository {

    ProductReview save(ProductReview review);

    Optional<ProductReview> findById(UUID reviewId);

    boolean existsByOrderItemId(UUID orderItemId);

    List<ProductReview> findByProductId(UUID productId, Integer rating, int page, int size);

    long countByProductId(UUID productId, Integer rating);

    ProductReviewSummary getSummaryByProductId(UUID productId);

    ProductReviewSummary getSummaryBySellerId(UUID sellerId);

    List<ProductReviewSummary> getSummariesByProductIds(List<UUID> productIds);

    List<ProductReview> findByBuyerId(UUID buyerId, int page, int size);

    long countByBuyerId(UUID buyerId);
}
