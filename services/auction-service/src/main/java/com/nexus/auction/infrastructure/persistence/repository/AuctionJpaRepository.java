package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionJpaRepository extends JpaRepository<AuctionEntity, UUID>, JpaSpecificationExecutor<AuctionEntity> {

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra SKU đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsBySkuIdAndStatusIn(UUID skuId, Collection<AuctionStatus> statuses);

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra Product đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsByProductIdAndStatusIn(UUID productId, Collection<AuctionStatus> statuses);

    boolean existsByProductId(UUID productId);

    long countByProductId(UUID productId);

    long countByProductIdAndStatusIn(UUID productId, Collection<AuctionStatus> statuses);

    boolean existsBySkuId(UUID skuId);

    long countBySkuId(UUID skuId);

    long countBySkuIdAndStatusIn(UUID skuId, Collection<AuctionStatus> statuses);

    /**
     * BR-02 (SRS 3.5.1): Đếm số phiên đang mở (SCHEDULED + ACTIVE) của một Seller.
     */
    long countBySellerIdAndStatusIn(UUID sellerId, Collection<AuctionStatus> statuses);

    List<AuctionEntity> findBySellerIdOrderByCreatedAtDesc(UUID sellerId);

    List<AuctionEntity> findByStatusAndStartTimeLessThanEqual(AuctionStatus status, Instant now);

    List<AuctionEntity> findByStatusAndEndTimeLessThanEqual(AuctionStatus status, Instant now);

    List<AuctionEntity> findByStatusAndHighestBidderIdAndIdNot(AuctionStatus status, UUID highestBidderId, UUID excludeAuctionId);

    /**
     * Tìm kiếm và phân trang phiên đấu giá của Seller kèm bộ lọc status và keyword.
     * Dùng Specification để tránh lỗi PostgreSQL 42P18 khi tham số enum/UUID là null.
     */
    default Page<AuctionEntity> findBySellerWithFilters(
            UUID sellerId,
            AuctionStatus status,
            String keyword,
            Pageable pageable
    ) {
        return findAll(buildFilterSpec(sellerId, status, null, keyword), pageable);
    }

    /**
     * Tìm kiếm và phân trang toàn bộ phiên đấu giá cho Admin kèm bộ lọc.
     */
    default Page<AuctionEntity> findByAdminWithFilters(
            AuctionStatus status,
            UUID sellerId,
            VisibilityType visibility,
            String keyword,
            Pageable pageable
    ) {
        return findAll(buildFilterSpec(sellerId, status, visibility, keyword), pageable);
    }

    private static Specification<AuctionEntity> buildFilterSpec(
            UUID sellerId,
            AuctionStatus status,
            VisibilityType visibility,
            String keyword
    ) {
        return (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new java.util.ArrayList<>();
            if (sellerId != null) {
                predicates.add(cb.equal(root.get("sellerId"), sellerId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (visibility != null) {
                predicates.add(cb.equal(root.get("visibility"), visibility));
            }
            if (keyword != null && !keyword.isBlank()) {
                String pattern = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.like(cb.lower(cb.coalesce(root.get("productNameSnapshot"), "")), pattern));
            }
            if (query != null && query.getOrderList().isEmpty() && !Long.class.equals(query.getResultType())) {
                query.orderBy(cb.desc(root.get("createdAt")));
            }
            return cb.and(predicates.toArray(new jakarta.persistence.criteria.Predicate[0]));
        };
    }

    /**
     * Thống kê số lượng phiên và giá trị theo từng trạng thái của Seller cho Dashboard.
     */
    @Query("""
        SELECT a.status, count(a), coalesce(sum(a.bidCount), 0), coalesce(sum(a.finalPrice), 0), coalesce(sum(a.currentPrice), 0)
        FROM AuctionEntity a
        WHERE a.sellerId = :sellerId
        GROUP BY a.status
    """)
    List<Object[]> getSellerStatsGroupedByStatus(@Param("sellerId") UUID sellerId);

    /**
     * Thống kê toàn bộ phiên đấu giá theo trạng thái cho Admin Dashboard (toàn DB theo bộ lọc phạm vi).
     */
    @Query("""
        SELECT a.status, count(a), coalesce(sum(a.bidCount), 0), coalesce(sum(a.currentPrice), 0)
        FROM AuctionEntity a
        WHERE (:filterBySeller = false OR a.sellerId = :sellerId)
          AND (:filterByVisibility = false OR a.visibility = :visibility)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
        GROUP BY a.status
    """)
    List<Object[]> getAdminStatsGroupedByStatusInternal(
            @Param("filterBySeller") boolean filterBySeller,
            @Param("sellerId") UUID sellerId,
            @Param("filterByVisibility") boolean filterByVisibility,
            @Param("visibility") VisibilityType visibility,
            @Param("keyword") String keyword
    );

    default List<Object[]> getAdminStatsGroupedByStatus(
            UUID sellerId,
            VisibilityType visibility,
            String keyword
    ) {
        String cleanKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;
        return getAdminStatsGroupedByStatusInternal(
                sellerId != null,
                sellerId != null ? sellerId : new UUID(0L, 0L),
                visibility != null,
                visibility != null ? visibility : VisibilityType.PUBLIC,
                cleanKeyword
        );
    }

    /**
     * Khám phá danh sách phiên đấu giá công khai cho Guest / Anonymous viewers (không cần viewerId).
     */
    @Query(value = """
        SELECT a FROM AuctionEntity a
        WHERE (:filterByStatus = false OR a.status IN :statuses)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
          AND a.visibility = :publicVisibility
    """,
    countQuery = """
        SELECT count(a) FROM AuctionEntity a
        WHERE (:filterByStatus = false OR a.status IN :statuses)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
          AND a.visibility = :publicVisibility
    """)
    Page<AuctionEntity> findPublicDiscoveryAuctions(
            @Param("statuses") Collection<AuctionStatus> statuses,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("keyword") String keyword,
            @Param("publicVisibility") VisibilityType publicVisibility,
            Pageable pageable
    );

    /**
     * Khám phá danh sách phiên đấu giá cho Buyer và Guest có hỗ trợ Deep Visibility cho RESTRICTED.
     */
    @Query(value = """
        SELECT a FROM AuctionEntity a
        WHERE (:filterByStatus = false OR a.status IN :statuses)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
          AND (
            :isAdmin = true
            OR a.visibility = :publicVisibility
            OR (
              a.visibility = :restrictedVisibility
              AND :viewerId IS NOT NULL
              AND (
                a.sellerId = :viewerId
                OR EXISTS (
                  SELECT 1 FROM AuctionAllowedBidderEntity ab
                  WHERE ab.auctionId = a.id AND ab.userId = :viewerId
                )
              )
            )
          )
    """,
    countQuery = """
        SELECT count(a) FROM AuctionEntity a
        WHERE (:filterByStatus = false OR a.status IN :statuses)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
          AND (
            :isAdmin = true
            OR a.visibility = :publicVisibility
            OR (
              a.visibility = :restrictedVisibility
              AND :viewerId IS NOT NULL
              AND (
                a.sellerId = :viewerId
                OR EXISTS (
                  SELECT 1 FROM AuctionAllowedBidderEntity ab
                  WHERE ab.auctionId = a.id AND ab.userId = :viewerId
                )
              )
            )
          )
    """)
    Page<AuctionEntity> findDiscoveryAuctions(
            @Param("statuses") Collection<AuctionStatus> statuses,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("keyword") String keyword,
            @Param("viewerId") UUID viewerId,
            @Param("isAdmin") boolean isAdmin,
            @Param("publicVisibility") VisibilityType publicVisibility,
            @Param("restrictedVisibility") VisibilityType restrictedVisibility,
            Pageable pageable
    );

    long countByWinnerIdAndStatusIn(UUID winnerId, Collection<AuctionStatus> statuses);

    boolean existsBySlug(String slug);

    Optional<AuctionEntity> findBySlug(String slug);

    @Query("SELECT a.id FROM AuctionEntity a WHERE a.slug = :slug")
    Optional<UUID> findIdBySlug(@Param("slug") String slug);
}
