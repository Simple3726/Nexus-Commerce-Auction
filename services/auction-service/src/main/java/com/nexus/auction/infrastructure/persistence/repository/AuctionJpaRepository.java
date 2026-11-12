package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionJpaRepository extends JpaRepository<AuctionEntity, UUID> {

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra SKU đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsBySkuIdAndStatusIn(UUID skuId, Collection<AuctionStatus> statuses);

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra Product đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsByProductIdAndStatusIn(UUID productId, Collection<AuctionStatus> statuses);

    /**
     * BR-02 (SRS 3.5.1): Đếm số phiên đang mở (SCHEDULED + ACTIVE) của một Seller.
     */
    long countBySellerIdAndStatusIn(UUID sellerId, Collection<AuctionStatus> statuses);

    List<AuctionEntity> findBySellerIdOrderByCreatedAtDesc(UUID sellerId);

    List<AuctionEntity> findByStatusAndStartTimeLessThanEqual(AuctionStatus status, Instant now);

    List<AuctionEntity> findByStatusAndEndTimeLessThanEqual(AuctionStatus status, Instant now);

    /**
     * Tìm kiếm và phân trang phiên đấu giá của Seller kèm bộ lọc status và keyword.
     */
    @Query(value = """
        SELECT a FROM AuctionEntity a
        WHERE a.sellerId = :sellerId
          AND (:status IS NULL OR a.status = :status)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
        ORDER BY a.createdAt DESC
    """,
    countQuery = """
        SELECT count(a) FROM AuctionEntity a
        WHERE a.sellerId = :sellerId
          AND (:status IS NULL OR a.status = :status)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
    """)
    Page<AuctionEntity> findBySellerWithFilters(
            @Param("sellerId") UUID sellerId,
            @Param("status") AuctionStatus status,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    /**
     * Tìm kiếm và phân trang toàn bộ phiên đấu giá cho Admin kèm bộ lọc.
     */
    @Query(value = """
        SELECT a FROM AuctionEntity a
        WHERE (:status IS NULL OR a.status = :status)
          AND (:sellerId IS NULL OR a.sellerId = :sellerId)
          AND (:visibility IS NULL OR a.visibility = :visibility)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
        ORDER BY a.createdAt DESC
    """,
    countQuery = """
        SELECT count(a) FROM AuctionEntity a
        WHERE (:status IS NULL OR a.status = :status)
          AND (:sellerId IS NULL OR a.sellerId = :sellerId)
          AND (:visibility IS NULL OR a.visibility = :visibility)
          AND (CAST(:keyword AS string) IS NULL OR LOWER(COALESCE(a.productNameSnapshot, '')) LIKE LOWER(CONCAT('%', CAST(:keyword AS string), '%')))
    """)
    Page<AuctionEntity> findByAdminWithFilters(
            @Param("status") AuctionStatus status,
            @Param("sellerId") UUID sellerId,
            @Param("visibility") VisibilityType visibility,
            @Param("keyword") String keyword,
            Pageable pageable
    );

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
}
