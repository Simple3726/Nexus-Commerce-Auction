package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CategoryJpaRepository extends JpaRepository<CategoryJpaEntity, UUID> {
    Optional<CategoryJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE LOWER(c.slug) = LOWER(:slug)
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
              AND UPPER(c.status) = 'ACTIVE'
              AND c.deletedAt IS NULL
            """)
    Optional<CategoryJpaEntity> findActiveBySlugInContext(
            @Param("slug") String slug,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId
    );

    @Query("""
            SELECT (COUNT(c) > 0) FROM CategoryJpaEntity c
            WHERE LOWER(c.slug) = LOWER(:slug)
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
              AND c.deletedAt IS NULL
              AND (:excludeId IS NULL OR c.id <> :excludeId)
            """)
    boolean existsActiveSlugInContext(
            @Param("slug") String slug,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId,
            @Param("excludeId") UUID excludeId
    );

    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("SELECT c FROM CategoryJpaEntity c WHERE c.id = :id")
    Optional<CategoryJpaEntity> findByIdForShare(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CategoryJpaEntity c WHERE c.id = :id")
    Optional<CategoryJpaEntity> findByIdForUpdate(@Param("id") UUID id);

    /**
     * Returns every direct child, including inactive or soft-deleted rows.
     * V6 mapping invariants intentionally evaluate the same unfiltered set.
     */
    List<CategoryJpaEntity> findByParentId(UUID parentId);

    /**
     * Fetches an in-context lineage in root-to-selected order. A missing,
     * cross-context, cyclic, or over-depth parent stops the CTE before a root
     * is reached so the caller can reject the hierarchy without exposing it.
     */
    @Query(value = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            , category_lineage (
                id, parent_id, name, slug, description, level, status, created_at, updated_at,
                deleted_at, created_by, updated_by, scope, seller_id, domain_type,
                mapping_public, path, traversal_depth
            ) AS (
                SELECT c.id,
                       c.parent_id,
                       c.name,
                       c.slug,
                       c.description,
                       c.level,
                       c.status,
                       c.created_at,
                       c.updated_at,
                       c.deleted_at,
                       c.created_by,
                       c.updated_by,
                       c.scope,
                       c.seller_id,
                       c.domain_type,
                       (CAST(:scope AS varchar) <> 'STORE'
                           OR c.id IN (SELECT store_category_id FROM public_store_categories)),
                       ARRAY[c.id]::uuid[],
                       1
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                UNION ALL
                SELECT parent.id,
                       parent.parent_id,
                       parent.name,
                       parent.slug,
                       parent.description,
                       parent.level,
                       parent.status,
                       parent.created_at,
                       parent.updated_at,
                       parent.deleted_at,
                       parent.created_by,
                       parent.updated_by,
                       parent.scope,
                       parent.seller_id,
                       parent.domain_type,
                       lineage.mapping_public
                           AND (CAST(:scope AS varchar) <> 'STORE'
                               OR parent.id IN (SELECT store_category_id FROM public_store_categories)),
                       lineage.path || parent.id,
                       lineage.traversal_depth + 1
                FROM category_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                    AND parent.scope = CAST(:scope AS varchar)
                    AND parent.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.traversal_depth < :maxDepth
                  AND NOT parent.id = ANY(lineage.path)
            ),
            valid_mapping_lineage AS (
                SELECT 1
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND mapping_public
            )
            SELECT id,
                   parent_id,
                   name,
                   slug,
                   description,
                   level,
                   status,
                   created_at,
                   updated_at,
                   deleted_at,
                   created_by,
                   updated_by,
                   scope,
                   seller_id,
                   domain_type
            FROM category_lineage
            WHERE EXISTS (SELECT 1 FROM valid_mapping_lineage)
            ORDER BY traversal_depth DESC
            """, nativeQuery = true)
    List<CategoryJpaEntity> findLineageInContext(
            @Param("categoryId") UUID categoryId,
            @Param("scope") String scope,
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth
    );

    /**
     * Traverses only the public subtree rooted at the selected Category. The
     * CTE returns a cycle marker rather than silently accepting malformed data.
     */
    @Query(value = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            , category_descendants (category_id, absolute_depth, path, cycle_detected) AS (
                SELECT c.id,
                       CAST(:selectedDepth AS integer),
                       ARRAY[c.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories c
                WHERE c.id = :categoryId
                  AND c.scope = CAST(:scope AS varchar)
                  AND c.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                  AND UPPER(c.status) = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND (CAST(:scope AS varchar) <> 'STORE'
                       OR c.id IN (SELECT store_category_id FROM public_store_categories))
                UNION ALL
                SELECT child.id,
                       descendants.absolute_depth + 1,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = CAST(:scope AS varchar)
                    AND child.seller_id IS NOT DISTINCT FROM CAST(:sellerId AS uuid)
                    AND UPPER(child.status) = 'ACTIVE'
                    AND child.deleted_at IS NULL
                    AND (CAST(:scope AS varchar) <> 'STORE'
                         OR child.id IN (SELECT store_category_id FROM public_store_categories))
                WHERE descendants.absolute_depth < :maxDepth
                  AND NOT descendants.cycle_detected
            )
            SELECT category_id AS "categoryId",
                   cycle_detected AS "cycleDetected"
            FROM category_descendants
            """, nativeQuery = true)
    List<CategoryTraversalRow> findPublicDescendantTraversalInContext(
            @Param("categoryId") UUID categoryId,
            @Param("scope") String scope,
            @Param("sellerId") UUID sellerId,
            @Param("selectedDepth") int selectedDepth,
            @Param("maxDepth") int maxDepth
    );

    default Page<CategoryJpaEntity> findPublicRootsInContext(
            CategoryScope scope,
            UUID sellerId,
            Pageable pageable
    ) {
        if (scope == CategoryScope.STORE) {
            return findPublicStoreRootsInContext(
                    sellerId, CategoryHierarchyPolicy.maxDepth(), pageable);
        }
        return findPublicGlobalRoots(pageable);
    }

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId IS NULL
              AND c.scope = com.nexus.catalog.domain.model.CategoryScope.GLOBAL
              AND c.sellerId IS NULL
              AND UPPER(c.status) = 'ACTIVE'
              AND c.deletedAt IS NULL
            """)
    Page<CategoryJpaEntity> findPublicGlobalRoots(Pageable pageable);

    @Query(value = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            SELECT c.*
            FROM catalog_svc.categories c
            JOIN public_store_categories public_store ON public_store.store_category_id = c.id
            WHERE c.parent_id IS NULL
              AND c.scope = 'STORE'
              AND c.seller_id = :sellerId
              AND c.status = 'ACTIVE'
              AND c.deleted_at IS NULL
            ORDER BY c.name ASC, c.id ASC
            """, countQuery = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            SELECT COUNT(*)
            FROM catalog_svc.categories c
            JOIN public_store_categories public_store ON public_store.store_category_id = c.id
            WHERE c.parent_id IS NULL
              AND c.scope = 'STORE'
              AND c.seller_id = :sellerId
              AND c.status = 'ACTIVE'
              AND c.deleted_at IS NULL
            """, nativeQuery = true)
    Page<CategoryJpaEntity> findPublicStoreRootsInContext(
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth,
            Pageable pageable
    );

    default Page<CategoryJpaEntity> findPublicChildrenInContext(
            UUID parentId,
            CategoryScope scope,
            UUID sellerId,
            Pageable pageable
    ) {
        if (scope == CategoryScope.STORE) {
            return findPublicStoreChildrenInContext(
                    parentId, sellerId, CategoryHierarchyPolicy.maxDepth(), pageable);
        }
        return findPublicGlobalChildrenInContext(parentId, pageable);
    }

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId = :parentId
              AND c.scope = com.nexus.catalog.domain.model.CategoryScope.GLOBAL
              AND c.sellerId IS NULL
              AND UPPER(c.status) = 'ACTIVE'
              AND c.deletedAt IS NULL
            """)
    Page<CategoryJpaEntity> findPublicGlobalChildrenInContext(
            @Param("parentId") UUID parentId,
            Pageable pageable
    );

    @Query(value = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            SELECT c.*
            FROM catalog_svc.categories c
            JOIN public_store_categories public_store ON public_store.store_category_id = c.id
            WHERE c.parent_id = :parentId
              AND c.scope = 'STORE'
              AND c.seller_id = :sellerId
              AND c.status = 'ACTIVE'
              AND c.deleted_at IS NULL
            ORDER BY c.name ASC, c.id ASC
            """, countQuery = PublicCategoryVisibilitySql.PUBLIC_STORE_CATEGORY_CTE + """
            SELECT COUNT(*)
            FROM catalog_svc.categories c
            JOIN public_store_categories public_store ON public_store.store_category_id = c.id
            WHERE c.parent_id = :parentId
              AND c.scope = 'STORE'
              AND c.seller_id = :sellerId
              AND c.status = 'ACTIVE'
              AND c.deleted_at IS NULL
            """, nativeQuery = true)
    Page<CategoryJpaEntity> findPublicStoreChildrenInContext(
            @Param("parentId") UUID parentId,
            @Param("sellerId") UUID sellerId,
            @Param("maxDepth") int maxDepth,
            Pageable pageable
    );

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.id = :id
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
            """)
    Optional<CategoryJpaEntity> findByIdInContext(
            @Param("id") UUID id,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId
    );

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId IN :parentIds
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
            """)
    List<CategoryJpaEntity> findByParentIdInContext(
            @Param("parentIds") Collection<UUID> parentIds,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId
    );
    List<CategoryJpaEntity> findByParentIdAndStatusAndDeletedAtIsNull(UUID parentId, String status);

    List<CategoryJpaEntity> findByParentIdInAndStatusAndDeletedAtIsNull(Collection<UUID> parentIds, String status);

    List<CategoryJpaEntity> findByParentIdAndDeletedAtIsNull(UUID parentId);

    List<CategoryJpaEntity> findAllByScopeAndDeletedAtIsNullOrderByLevelAscNameAsc(CategoryScope scope);

    boolean existsByParentIdAndDeletedAtIsNull(UUID parentId);
}
