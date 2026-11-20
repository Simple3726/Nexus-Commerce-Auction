package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.ProductReviewJpaEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ProductReviewSpringDataRepository extends JpaRepository<ProductReviewJpaEntity, UUID> {

    boolean existsByOrderItemId(UUID orderItemId);

    @Query("SELECT r FROM ProductReviewJpaEntity r WHERE r.productId = :productId " +
           "AND (:rating IS NULL OR r.rating = :rating) " +
           "ORDER BY r.createdAt DESC")
    Page<ProductReviewJpaEntity> findByProductIdAndRating(
            @Param("productId") UUID productId,
            @Param("rating") Integer rating,
            Pageable pageable
    );

    @Query("SELECT COUNT(r) FROM ProductReviewJpaEntity r WHERE r.productId = :productId " +
           "AND (:rating IS NULL OR r.rating = :rating)")
    long countByProductIdAndRating(
            @Param("productId") UUID productId,
            @Param("rating") Integer rating
    );

    @Query("SELECT AVG(r.rating) FROM ProductReviewJpaEntity r WHERE r.productId = :productId")
    Double findAverageRatingByProductId(@Param("productId") UUID productId);

    @Query("SELECT r.rating, COUNT(r) FROM ProductReviewJpaEntity r WHERE r.productId = :productId GROUP BY r.rating")
    List<Object[]> countGroupByRatingByProductId(@Param("productId") UUID productId);

    @Query("SELECT r.rating, COUNT(r) FROM ProductReviewJpaEntity r WHERE r.sellerId = :sellerId GROUP BY r.rating")
    List<Object[]> countGroupByRatingBySellerId(@Param("sellerId") UUID sellerId);

    @Query("SELECT r.productId, r.rating, COUNT(r) FROM ProductReviewJpaEntity r WHERE r.productId IN :productIds GROUP BY r.productId, r.rating")
    List<Object[]> countGroupByRatingByProductIds(@Param("productIds") List<UUID> productIds);

    Page<ProductReviewJpaEntity> findByBuyerIdOrderByCreatedAtDesc(UUID buyerId, Pageable pageable);

    long countByBuyerId(UUID buyerId);
}
