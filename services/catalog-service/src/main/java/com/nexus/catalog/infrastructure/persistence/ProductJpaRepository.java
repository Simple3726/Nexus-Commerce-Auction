package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public interface ProductJpaRepository extends JpaRepository<ProductJpaEntity, UUID>,
                                              JpaSpecificationExecutor<ProductJpaEntity>,
                                              ProductSearchCustomRepository {

    /**
     * Public visibility is defined by a CURRENT membership whose category has an
     * entirely ACTIVE, non-deleted, same-context lineage. STORE memberships
     * additionally need the category seller to match the product seller. The
     * recursive CTE starts a lineage for every category, stops once a
     * non-public or cross-context node is found, and marks repeated IDs as
     * cycles. A missing ancestor never reaches a root row and therefore cannot
     * make a membership public.
     */
    @Query(value = """
            WITH RECURSIVE category_lineage (category_id, parent_id, category_scope, category_seller_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.scope,
                       c.seller_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL
                           AND (
                               (c.scope = 'GLOBAL' AND c.seller_id IS NULL)
                               OR (c.scope = 'STORE' AND c.seller_id IS NOT NULL)
                           ),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.category_scope,
                       lineage.category_seller_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope = lineage.category_scope
                           AND parent.seller_id IS NOT DISTINCT FROM lineage.category_seller_id,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path)
                FROM category_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND cardinality(lineage.path) < :maxDepth
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id, category_scope, category_seller_id
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            )
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
                    AND (
                        eligible.category_scope = 'GLOBAL'
                        OR (eligible.category_scope = 'STORE' AND eligible.category_seller_id = p.seller_id)
                    )
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = """
            WITH RECURSIVE category_lineage (category_id, parent_id, category_scope, category_seller_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.scope,
                       c.seller_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL
                           AND (
                               (c.scope = 'GLOBAL' AND c.seller_id IS NULL)
                               OR (c.scope = 'STORE' AND c.seller_id IS NOT NULL)
                           ),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.category_scope,
                       lineage.category_seller_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope = lineage.category_scope
                           AND parent.seller_id IS NOT DISTINCT FROM lineage.category_seller_id,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path)
                FROM category_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND cardinality(lineage.path) < :maxDepth
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id, category_scope, category_seller_id
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            )
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
                    AND (
                        eligible.category_scope = 'GLOBAL'
                        OR (eligible.category_scope = 'STORE' AND eligible.category_seller_id = p.seller_id)
                    )
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProducts(@Param("maxDepth") int maxDepth, Pageable pageable);

    /**
     * Public listing for one selected Category. The lineage check starts at the
     * requested Category rather than creating a recursive lineage for every
     * Marketplace Category. After the selected lineage reaches a public root,
     * the second CTE visits only its public, same-context subtree.
     */
    @Query(value = """
            WITH RECURSIVE selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1
                FROM selected_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id,
                       CAST(:selectedDepth AS integer),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id,
                       descendants.absolute_depth + 1,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE'
                    AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id
                FROM category_descendants
                WHERE NOT has_cycle
            )
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND (CAST(:scope AS varchar) = 'GLOBAL' OR p.seller_id = CAST(:sellerId AS uuid))
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = """
            WITH RECURSIVE selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1
                FROM selected_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id,
                       CAST(:selectedDepth AS integer),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id,
                       descendants.absolute_depth + 1,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE'
                    AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id
                FROM category_descendants
                WHERE NOT has_cycle
            )
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND (CAST(:scope AS varchar) = 'GLOBAL' OR p.seller_id = CAST(:sellerId AS uuid))
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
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

    /**
     * Filtered variant of the selected-category CTE. The sort parameter is an
     * enum name produced by {@code CategoryProductSort}, never raw request SQL.
     */
    @Query(value = """
            WITH RECURSIVE selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1
                FROM selected_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id,
                       CAST(:selectedDepth AS integer),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id,
                       descendants.absolute_depth + 1,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE'
                    AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id
                FROM category_descendants
                WHERE NOT has_cycle
            ),
            filtered_products AS (
                SELECT DISTINCT p.*
                FROM catalog_svc.products p
                WHERE p.status = 'ACTIVE'
                  AND p.deleted_at IS NULL
                  AND (CAST(:scope AS varchar) = 'GLOBAL' OR p.seller_id = CAST(:sellerId AS uuid))
                  AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
                  AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
                  AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
                  AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
                  AND EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_category_memberships pcm
                      JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                      WHERE pcm.product_id = p.id
                  )
            )
            SELECT filtered_products.*
            FROM filtered_products
            ORDER BY
                CASE WHEN CAST(:sort AS varchar) = 'NEWEST' THEN filtered_products.created_at END DESC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_ASC' THEN filtered_products.display_price END ASC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_DESC' THEN filtered_products.display_price END DESC,
                filtered_products.id ASC
            """, countQuery = """
            WITH RECURSIVE selected_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT c.parent_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM selected_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_category AS (
                SELECT 1
                FROM selected_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            category_descendants (category_id, absolute_depth, path, has_cycle) AS (
                SELECT c.id,
                       CAST(:selectedDepth AS integer),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND c.status = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_category)
                UNION ALL
                SELECT child.id,
                       descendants.absolute_depth + 1,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND child.status = 'ACTIVE'
                    AND child.deleted_at IS NULL
                WHERE descendants.absolute_depth < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id
                FROM category_descendants
                WHERE NOT has_cycle
            )
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND (CAST(:scope AS varchar) = 'GLOBAL' OR p.seller_id = CAST(:sellerId AS uuid))
              AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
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

    /**
     * STORE-category listing. The caller supplies only category IDs obtained
     * from a validated, same-context public tree; the seller predicate is the
     * final defense against a legacy or manually-created cross-seller link.
     */
    @Query(value = """
            SELECT DISTINCT p.*
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND p.seller_id = :sellerId
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  WHERE pcm.product_id = p.id
                    AND pcm.category_id IN (:categoryIds)
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND p.seller_id = :sellerId
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  WHERE pcm.product_id = p.id
                    AND pcm.category_id IN (:categoryIds)
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActiveProductsByEligibleCategoryIdsForSeller(
            @Param("categoryIds") Set<UUID> categoryIds,
            @Param("sellerId") UUID sellerId,
            Pageable pageable
    );

    @Query(value = """
            WITH filtered_products AS (
                SELECT DISTINCT p.*
                FROM catalog_svc.products p
                WHERE p.status = 'ACTIVE'
                  AND p.deleted_at IS NULL
                  AND p.seller_id = :sellerId
                  AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
                  AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
                  AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
                  AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
                  AND EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_category_memberships pcm
                      WHERE pcm.product_id = p.id
                        AND pcm.category_id IN (:categoryIds)
                  )
            )
            SELECT filtered_products.*
            FROM filtered_products
            ORDER BY
                CASE WHEN CAST(:sort AS varchar) = 'NEWEST' THEN filtered_products.created_at END DESC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_ASC' THEN filtered_products.display_price END ASC,
                CASE WHEN CAST(:sort AS varchar) = 'PRICE_DESC' THEN filtered_products.display_price END DESC,
                filtered_products.id ASC
            """, countQuery = """
            SELECT COUNT(DISTINCT p.id)
            FROM catalog_svc.products p
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND p.seller_id = :sellerId
              AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (NOT CAST(:vndCurrencyRequired AS boolean) OR p.currency = CAST(:currency AS varchar))
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  WHERE pcm.product_id = p.id
                    AND pcm.category_id IN (:categoryIds)
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActiveProductsByEligibleCategoryIdsForSellerFiltered(
            @Param("categoryIds") Set<UUID> categoryIds,
            @Param("sellerId") UUID sellerId,
            @Param("minPrice") BigDecimal minPrice,
            @Param("maxPrice") BigDecimal maxPrice,
            @Param("condition") String condition,
            @Param("sort") String sort,
            @Param("vndCurrencyRequired") boolean vndCurrencyRequired,
            @Param("currency") String currency,
            Pageable pageable
    );

    @Query(value = """
            WITH RECURSIVE category_lineage (category_id, parent_id, category_scope, category_seller_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.scope,
                       c.seller_id,
                       c.status = 'ACTIVE'
                           AND c.deleted_at IS NULL
                           AND (
                               (c.scope = 'GLOBAL' AND c.seller_id IS NULL)
                               OR (c.scope = 'STORE' AND c.seller_id IS NOT NULL)
                           ),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.category_scope,
                       lineage.category_seller_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope = lineage.category_scope
                           AND parent.seller_id IS NOT DISTINCT FROM lineage.category_seller_id,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path)
                FROM category_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND cardinality(lineage.path) < :maxDepth
            ),
            eligible_categories AS (
                SELECT DISTINCT category_id, category_scope, category_seller_id
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            )
            SELECT p.*
            FROM catalog_svc.products p
            WHERE p.id = :productId
              AND p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND EXISTS (
                  SELECT 1
                  FROM catalog_svc.product_category_memberships pcm
                  JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                  WHERE pcm.product_id = p.id
                    AND (
                        eligible.category_scope = 'GLOBAL'
                        OR (eligible.category_scope = 'STORE' AND eligible.category_seller_id = p.seller_id)
                    )
              )
            """, nativeQuery = true)
    Optional<ProductJpaEntity> findActivePublicById(
            @Param("productId") UUID productId,
            @Param("maxDepth") int maxDepth
    );

    Page<ProductJpaEntity> findByDeletedAtIsNull(Pageable pageable);

    Optional<ProductJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    /**
     * Serializes Product moderation transitions. This deliberately includes
     * soft-deleted Products because Hide is independent from lifecycle state.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT product FROM ProductJpaEntity product WHERE product.id = :productId")
    Optional<ProductJpaEntity> findByIdForModerationUpdate(@Param("productId") UUID productId);
}
