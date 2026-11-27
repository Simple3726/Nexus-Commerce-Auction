package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductJpaRepository extends JpaRepository<ProductJpaEntity, UUID>,
        JpaSpecificationExecutor<ProductJpaEntity>, ProductSearchCustomRepository {

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE EXISTS (
                SELECT 1
                FROM catalog_svc.product_variants variant
                WHERE variant.product_id = p.id
                  AND variant.status = 'ACTIVE'
                  AND variant.deleted_at IS NULL
            )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE EXISTS (
                SELECT 1
                FROM catalog_svc.product_variants variant
                WHERE variant.product_id = p.id
                  AND variant.status = 'ACTIVE'
                  AND variant.deleted_at IS NULL
            )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProducts(@Param("maxDepth") int maxDepth, Pageable pageable);

    /** GLOBAL F24: selected GLOBAL Category plus public GLOBAL descendants. */
    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id, c.status = 'ACTIVE' AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[], FALSE, 1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public AND parent.status = 'ACTIVE' AND parent.deleted_at IS NULL,
                       lineage.path || parent.id, parent.id = ANY(lineage.path), lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL AND lineage.path_public
                  AND NOT lineage.has_cycle AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1 FROM selected_lineage
                WHERE parent_id IS NULL AND path_public AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id, CAST(:selectedDepth AS integer), ARRAY[c.id]::uuid[], FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE' AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id, descendants.absolute_depth + 1,
                       descendants.path || child.id, child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE' AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth AND NOT descendants.has_cycle
            ),
            selected_global_categories AS (
                SELECT DISTINCT category_id FROM category_descendants WHERE NOT has_cycle
            )
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE EXISTS (
                SELECT 1
                FROM visible_own_store_memberships membership
                JOIN selected_global_categories selected
                    ON selected.category_id = membership.global_category_id
                WHERE membership.product_id = p.id
            )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id, c.status = 'ACTIVE' AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[], FALSE, 1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public AND parent.status = 'ACTIVE' AND parent.deleted_at IS NULL,
                       lineage.path || parent.id, parent.id = ANY(lineage.path), lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL AND lineage.path_public
                  AND NOT lineage.has_cycle AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1 FROM selected_lineage
                WHERE parent_id IS NULL AND path_public AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id, CAST(:selectedDepth AS integer), ARRAY[c.id]::uuid[], FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE' AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id, descendants.absolute_depth + 1,
                       descendants.path || child.id, child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE' AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth AND NOT descendants.has_cycle
            ),
            selected_global_categories AS (
                SELECT DISTINCT category_id FROM category_descendants WHERE NOT has_cycle
            )
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE EXISTS (
                SELECT 1
                FROM visible_own_store_memberships membership
                JOIN selected_global_categories selected
                    ON selected.category_id = membership.global_category_id
                WHERE membership.product_id = p.id
            )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProductsBySelectedCategory(
            @Param("categoryId") UUID categoryId,
            @Param("scope") String scope,
            @Param("sellerId") UUID sellerId,
            @Param("selectedDepth") int selectedDepth,
            @Param("maxDepth") int maxDepth,
            Pageable pageable
    );

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id, c.status = 'ACTIVE' AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[], FALSE, 1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public AND parent.status = 'ACTIVE' AND parent.deleted_at IS NULL,
                       lineage.path || parent.id, parent.id = ANY(lineage.path), lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL AND lineage.path_public
                  AND NOT lineage.has_cycle AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1 FROM selected_lineage
                WHERE parent_id IS NULL AND path_public AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id, CAST(:selectedDepth AS integer), ARRAY[c.id]::uuid[], FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE' AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id, descendants.absolute_depth + 1,
                       descendants.path || child.id, child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE' AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth AND NOT descendants.has_cycle
            ),
            selected_global_categories AS (
                SELECT DISTINCT category_id FROM category_descendants WHERE NOT has_cycle
            ),
            filtered_products AS (
                SELECT DISTINCT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                WHERE (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
                  AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
                  AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
                  AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
                  AND EXISTS (
                      SELECT 1 FROM visible_own_store_memberships membership
                      JOIN selected_global_categories selected
                          ON selected.category_id = membership.global_category_id
                      WHERE membership.product_id = p.id
                  )
            )
            SELECT filtered_products.*
            FROM filtered_products
            ORDER BY
                CASE WHEN CAST(:sort AS varchar) = 'NEWEST' THEN filtered_products.created_at END DESC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_ASC' THEN filtered_products.display_price END ASC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_DESC' THEN filtered_products.display_price END DESC,
                filtered_products.id ASC
            """, countQuery = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id, c.status = 'ACTIVE' AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[], FALSE, 1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public AND parent.status = 'ACTIVE' AND parent.deleted_at IS NULL,
                       lineage.path || parent.id, parent.id = ANY(lineage.path), lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL AND lineage.path_public
                  AND NOT lineage.has_cycle AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1 FROM selected_lineage
                WHERE parent_id IS NULL AND path_public AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id, CAST(:selectedDepth AS integer), ARRAY[c.id]::uuid[], FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE' AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id, descendants.absolute_depth + 1,
                       descendants.path || child.id, child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE' AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth AND NOT descendants.has_cycle
            ),
            selected_global_categories AS (
                SELECT DISTINCT category_id FROM category_descendants WHERE NOT has_cycle
            )
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
              AND EXISTS (
                  SELECT 1 FROM visible_own_store_memberships membership
                  JOIN selected_global_categories selected
                      ON selected.category_id = membership.global_category_id
                  WHERE membership.product_id = p.id
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProductsBySelectedCategoryFiltered(
            @Param("categoryId") UUID categoryId,
            @Param("scope") String scope,
            @Param("sellerId") UUID sellerId,
            @Param("selectedDepth") int selectedDepth,
            @Param("maxDepth") int maxDepth,
            @Param("minPrice") BigDecimal minPrice,
            @Param("maxPrice") BigDecimal maxPrice,
            @Param("condition") String condition,
            @Param("sort") String sort,
            @Param("vndCurrencyRequired") boolean vndCurrencyRequired,
            @Param("currency") String currency,
            Pageable pageable
    );

    default Page<ProductJpaEntity> findActiveProductsByEligibleCategoryIdsForSeller(
            Set<UUID> categoryIds, UUID sellerId, Pageable pageable
    ) {
        return findVisibleProductsByEligibleStoreCategoryIdsForSeller(
                categoryIds, sellerId, CategoryHierarchyPolicy.maxDepth(), pageable);
    }

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.seller_id = :sellerId
              AND EXISTS (
                  SELECT 1 FROM visible_own_store_memberships membership
                  WHERE membership.product_id = p.id
                    AND membership.store_category_id IN (:categoryIds)
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.seller_id = :sellerId
              AND EXISTS (
                  SELECT 1 FROM visible_own_store_memberships membership
                  WHERE membership.product_id = p.id
                    AND membership.store_category_id IN (:categoryIds)
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findVisibleProductsByEligibleStoreCategoryIdsForSeller(
            @Param("categoryIds") Set<UUID> categoryIds,
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth,
            Pageable pageable
    );

    default Page<ProductJpaEntity> findActiveProductsByEligibleCategoryIdsForSellerFiltered(
            Set<UUID> categoryIds,
            UUID sellerId,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String sort,
            boolean vndCurrencyRequired,
            String currency,
            Pageable pageable
    ) {
        return findVisibleProductsByEligibleStoreCategoryIdsForSellerFiltered(
                categoryIds, sellerId, CategoryHierarchyPolicy.maxDepth(), minPrice, maxPrice,
                condition, sort, vndCurrencyRequired, currency, pageable);
    }

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , filtered_products AS (
                SELECT DISTINCT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                WHERE p.seller_id = :sellerId
                  AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
                  AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
                  AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
                  AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
                  AND EXISTS (
                      SELECT 1 FROM visible_own_store_memberships membership
                      WHERE membership.product_id = p.id
                        AND membership.store_category_id IN (:categoryIds)
                  )
            )
            SELECT filtered_products.*
            FROM filtered_products
            ORDER BY
                CASE WHEN CAST(:sort AS varchar) = 'NEWEST' THEN filtered_products.created_at END DESC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_ASC' THEN filtered_products.display_price END ASC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_DESC' THEN filtered_products.display_price END DESC,
                filtered_products.id ASC
            """, countQuery = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.seller_id = :sellerId
              AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
              AND EXISTS (
                  SELECT 1 FROM visible_own_store_memberships membership
                  WHERE membership.product_id = p.id
                    AND membership.store_category_id IN (:categoryIds)
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findVisibleProductsByEligibleStoreCategoryIdsForSellerFiltered(
            @Param("categoryIds") Set<UUID> categoryIds,
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth,
            @Param("minPrice") BigDecimal minPrice,
            @Param("maxPrice") BigDecimal maxPrice,
            @Param("condition") String condition,
            @Param("sort") String sort,
            @Param("vndCurrencyRequired") boolean vndCurrencyRequired,
            @Param("currency") String currency,
            Pageable pageable
    );

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCT_BY_ID_CTE + """
            SELECT p.*
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.id = :productId
            """, nativeQuery = true)
    Optional<ProductJpaEntity> findActivePublicById(
            @Param("productId") UUID productId,
            @Param("maxDepth") int maxDepth
    );

    Page<ProductJpaEntity> findByDeletedAtIsNull(Pageable pageable);

    Page<ProductJpaEntity> findBySellerIdAndDeletedAtIsNull(UUID sellerId, Pageable pageable);

    Page<ProductJpaEntity> findBySellerIdAndStatusAndDeletedAtIsNull(UUID sellerId, ProductStatus status, Pageable pageable);

    long countBySellerIdAndStatusAndDeletedAtIsNull(UUID sellerId, ProductStatus status);

    @Query(value = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.seller_id = :sellerId
              AND p.currency = :currency
            """, nativeQuery = true)
    long countActivePublicProductsBySellerId(
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth,
            @Param("currency") String currency
    );

    default long countActivePublicProductsBySellerId(UUID sellerId) {
        return countActivePublicProductsBySellerId(
                sellerId,
                CategoryHierarchyPolicy.maxDepth(),
                com.nexus.catalog.domain.model.ProductCurrencyPolicy.VND
        );
    }

    @Query(value = """
            SELECT DISTINCT ON (p.id)
                   p.id AS product_id,
                   COALESCE(gcat_direct.id, gcat_member.id, cat_direct.id) AS category_id,
                   COALESCE(gcat_direct.name, gcat_member.name, cat_direct.name) AS category_name
            FROM catalog_svc.products p
            LEFT JOIN catalog_svc.categories cat_direct
                ON cat_direct.id = p.category_id
            LEFT JOIN catalog_svc.store_category_global_mappings map_direct
                ON map_direct.store_category_id = p.category_id
               AND map_direct.status = 'APPROVED'
            LEFT JOIN catalog_svc.categories gcat_direct
                ON gcat_direct.id = map_direct.global_category_id
            LEFT JOIN catalog_svc.product_category_memberships pcm
                ON pcm.product_id = p.id
            LEFT JOIN catalog_svc.store_category_global_mappings map_member
                ON map_member.store_category_id = pcm.category_id
               AND map_member.status = 'APPROVED'
            LEFT JOIN catalog_svc.categories gcat_member
                ON gcat_member.id = COALESCE(map_member.global_category_id, pcm.category_id)
               AND gcat_member.scope = 'GLOBAL'
            WHERE p.id IN (:productIds)
            ORDER BY p.id,
                     (gcat_direct.id IS NOT NULL) DESC,
                     (gcat_member.id IS NOT NULL) DESC,
                     gcat_member.level DESC NULLS LAST,
                     gcat_member.id ASC NULLS LAST
            """, nativeQuery = true)
    List<ProductPublicCategoryRow> findCanonicalCategoriesByProductIds(@Param("productIds") Collection<UUID> productIds);

    Optional<ProductJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT product FROM ProductJpaEntity product WHERE product.id = :productId")
    Optional<ProductJpaEntity> findByIdForModerationUpdate(@Param("productId") UUID productId);

    boolean existsByCategoryId(UUID categoryId);

    boolean existsByCategoryIdAndDeletedAtIsNull(UUID categoryId);
}
