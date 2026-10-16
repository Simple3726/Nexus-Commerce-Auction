package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public interface ProductJpaRepository extends JpaRepository<ProductJpaEntity, UUID> {

    /**
     * Public visibility is defined by a CURRENT membership whose category has an
     * entirely ACTIVE, non-deleted lineage. The recursive CTE starts a lineage
     * for every category, stops once a non-public node is found, and marks
     * repeated IDs as cycles. A missing ancestor never reaches a root row and
     * therefore cannot make a membership public.
     */
    @Query(value = """
            WITH RECURSIVE category_lineage (category_id, parent_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.status = 'ACTIVE' AND c.deleted_at IS NULL AND c.scope IS NOT NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope IS NOT NULL,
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
                SELECT DISTINCT category_id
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
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = """
            WITH RECURSIVE category_lineage (category_id, parent_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.status = 'ACTIVE' AND c.deleted_at IS NULL AND c.scope IS NOT NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope IS NOT NULL,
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
                SELECT DISTINCT category_id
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
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProducts(@Param("maxDepth") int maxDepth, Pageable pageable);

    @Query(value = """
            WITH RECURSIVE category_lineage (category_id, parent_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.status = 'ACTIVE' AND c.deleted_at IS NULL AND c.scope IS NOT NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope IS NOT NULL,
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
                SELECT DISTINCT category_id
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
                    AND pcm.category_id IN (:categoryIds)
              )
            ORDER BY p.created_at DESC, p.id ASC
            """, countQuery = """
            WITH RECURSIVE category_lineage (category_id, parent_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.status = 'ACTIVE' AND c.deleted_at IS NULL AND c.scope IS NOT NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope IS NOT NULL,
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
                SELECT DISTINCT category_id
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
                    AND pcm.category_id IN (:categoryIds)
              )
            """, nativeQuery = true)
    Page<ProductJpaEntity> findActivePublicProductsByCategoryIds(
            @Param("categoryIds") Set<UUID> categoryIds,
            @Param("maxDepth") int maxDepth,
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
            WITH RECURSIVE category_lineage (category_id, parent_id, path_public, path, has_cycle) AS (
                SELECT c.id,
                       c.parent_id,
                       c.status = 'ACTIVE' AND c.deleted_at IS NULL AND c.scope IS NOT NULL,
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                UNION ALL
                SELECT lineage.category_id,
                       parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope IS NOT NULL,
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
                SELECT DISTINCT category_id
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
              )
            """, nativeQuery = true)
    Optional<ProductJpaEntity> findActivePublicById(
            @Param("productId") UUID productId,
            @Param("maxDepth") int maxDepth
    );

    Page<ProductJpaEntity> findByDeletedAtIsNull(Pageable pageable);

    Optional<ProductJpaEntity> findByIdAndDeletedAtIsNull(UUID id);
}
