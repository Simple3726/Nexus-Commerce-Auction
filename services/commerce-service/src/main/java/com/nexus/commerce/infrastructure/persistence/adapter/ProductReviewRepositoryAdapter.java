package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.ProductReview;
import com.nexus.commerce.domain.model.ProductReviewSummary;
import com.nexus.commerce.domain.repository.ProductReviewRepository;
import com.nexus.commerce.infrastructure.persistence.entity.ProductReviewJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ProductReviewSpringDataRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Component
@RequiredArgsConstructor
public class ProductReviewRepositoryAdapter implements ProductReviewRepository {

    private final ProductReviewSpringDataRepository repository;

    @Override
    public ProductReview save(ProductReview review) {
        ProductReviewJpaEntity entity = toEntity(review);
        ProductReviewJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<ProductReview> findById(UUID reviewId) {
        if (reviewId == null) {
            return Optional.empty();
        }
        return repository.findById(reviewId).map(this::toDomain);
    }

    @Override
    public boolean existsByOrderItemId(UUID orderItemId) {
        if (orderItemId == null) {
            return false;
        }
        return repository.existsByOrderItemId(orderItemId);
    }

    @Override
    public List<ProductReview> findByProductId(UUID productId, Integer rating, int page, int size) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(size, 100));
        Pageable pageable = PageRequest.of(pageIndex, pageSize);

        Page<ProductReviewJpaEntity> result = repository.findByProductIdAndRating(productId, rating, pageable);
        return result.getContent().stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public long countByProductId(UUID productId, Integer rating) {
        return repository.countByProductIdAndRating(productId, rating);
    }

    @Override
    public ProductReviewSummary getSummaryByProductId(UUID productId) {
        return buildSummaryFromStarCounts(productId, repository.countGroupByRatingByProductId(productId));
    }

    @Override
    public ProductReviewSummary getSummaryBySellerId(UUID sellerId) {
        return buildSummaryFromStarCounts(sellerId, repository.countGroupByRatingBySellerId(sellerId));
    }

    @Override
    public List<ProductReviewSummary> getSummariesByProductIds(List<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<Object[]>> grouped = new LinkedHashMap<>();
        for (UUID id : productIds) {
            if (id != null) {
                grouped.putIfAbsent(id, new ArrayList<>());
            }
        }
        if (grouped.isEmpty()) {
            return List.of();
        }

        List<Object[]> rows = repository.countGroupByRatingByProductIds(new ArrayList<>(grouped.keySet()));
        if (rows != null) {
            for (Object[] row : rows) {
                if (row.length >= 3 && row[0] instanceof UUID pid) {
                    grouped.computeIfAbsent(pid, k -> new ArrayList<>())
                            .add(new Object[]{row[1], row[2]});
                }
            }
        }

        List<ProductReviewSummary> summaries = new ArrayList<>(grouped.size());
        for (Map.Entry<UUID, List<Object[]>> entry : grouped.entrySet()) {
            summaries.add(buildSummaryFromStarCounts(entry.getKey(), entry.getValue()));
        }
        return summaries;
    }

    private ProductReviewSummary buildSummaryFromStarCounts(UUID targetId, List<Object[]> starCounts) {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int i = 5; i >= 1; i--) {
            distribution.put(i, 0L);
        }

        long total = 0L;
        long weightedSum = 0L;
        if (starCounts != null) {
            for (Object[] row : starCounts) {
                if (row.length >= 2 && row[0] instanceof Number r && row[1] instanceof Number c) {
                    int star = r.intValue();
                    long count = c.longValue();
                    distribution.put(star, count);
                    total += count;
                    weightedSum += star * count;
                }
            }
        }

        double roundedAvg = total > 0
                ? BigDecimal.valueOf((double) weightedSum / total)
                        .setScale(1, RoundingMode.HALF_UP)
                        .doubleValue()
                : 0.0;

        return ProductReviewSummary.builder()
                .productId(targetId)
                .averageRating(roundedAvg)
                .totalReviews(total)
                .ratingDistribution(distribution)
                .build();
    }

    @Override
    public List<ProductReview> findByBuyerId(UUID buyerId, int page, int size) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(size, 100));
        Pageable pageable = PageRequest.of(pageIndex, pageSize);

        Page<ProductReviewJpaEntity> result = repository.findByBuyerIdOrderByCreatedAtDesc(buyerId, pageable);
        return result.getContent().stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public long countByBuyerId(UUID buyerId) {
        return repository.countByBuyerId(buyerId);
    }

    private ProductReviewJpaEntity toEntity(ProductReview domain) {
        return ProductReviewJpaEntity.builder()
                .reviewId(domain.getReviewId())
                .orderId(domain.getOrderId())
                .orderItemId(domain.getOrderItemId())
                .productId(domain.getProductId())
                .skuId(domain.getSkuId())
                .sellerId(domain.getSellerId())
                .buyerId(domain.getBuyerId())
                .rating(domain.getRating())
                .comment(domain.getComment())
                .imageUrls(domain.getImageUrls() != null ? new ArrayList<>(domain.getImageUrls()) : new ArrayList<>())
                .createdAt(domain.getCreatedAt())
                .sellerReply(domain.getSellerReply())
                .sellerRepliedAt(domain.getSellerRepliedAt())
                .build();
    }

    private ProductReview toDomain(ProductReviewJpaEntity entity) {
        return ProductReview.builder()
                .reviewId(entity.getReviewId())
                .orderId(entity.getOrderId())
                .orderItemId(entity.getOrderItemId())
                .productId(entity.getProductId())
                .skuId(entity.getSkuId())
                .sellerId(entity.getSellerId())
                .buyerId(entity.getBuyerId())
                .rating(entity.getRating())
                .comment(entity.getComment())
                .imageUrls(entity.getImageUrls() != null ? new ArrayList<>(entity.getImageUrls()) : new ArrayList<>())
                .createdAt(entity.getCreatedAt())
                .sellerReply(entity.getSellerReply())
                .sellerRepliedAt(entity.getSellerRepliedAt())
                .build();
    }
}
