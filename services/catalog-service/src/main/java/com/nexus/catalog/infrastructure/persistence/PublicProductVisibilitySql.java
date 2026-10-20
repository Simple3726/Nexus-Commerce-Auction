package com.nexus.catalog.infrastructure.persistence;

/**
 * PostgreSQL CTE shared by every public Product read surface.
 *
 * <p>The CTE is intentionally set based.  It translates the Phase 4
 * {@code EffectiveProductVisibilityPolicy} into SQL without evaluating the
 * policy once per Product after pagination.  It deliberately keeps the
 * intermediate {@code visible_own_store_memberships} relation available to
 * callers which need to constrain a result to a GLOBAL target or a STORE
 * Category subtree.</p>
 */
public final class PublicProductVisibilitySql {

    private PublicProductVisibilitySql() {
    }

    /**
     * Requires a {@code :maxDepth} parameter.  The final CTE contains one row
     * per publicly visible Product.  Missing or malformed mapping/global
     * lineage is a Product-wide veto for an OWN STORE membership, which keeps
     * legacy data fail-closed.
     */
    public static final String EFFECTIVE_PUBLIC_PRODUCTS_CTE = """
            WITH RECURSIVE own_store_memberships (
                product_id, product_seller_id, store_category_id,
                global_category_id, mapping_status, mapping_present
            ) AS (
                SELECT pcm.product_id,
                       p.seller_id,
                       store_category.id,
                       mapping.global_category_id,
                       mapping.status,
                       mapping.store_category_id IS NOT NULL
                FROM catalog_svc.product_category_memberships pcm
                JOIN catalog_svc.products p ON p.id = pcm.product_id
                JOIN catalog_svc.categories store_category ON store_category.id = pcm.category_id
                LEFT JOIN catalog_svc.store_category_global_mappings mapping
                    ON mapping.store_category_id = store_category.id
                WHERE store_category.scope = 'STORE'
                  AND store_category.seller_id = p.seller_id
            ),
            store_lineage (
                product_id, store_category_id, product_seller_id,
                parent_id, category_level, lineage_valid, path,
                has_cycle, traversal_depth
            ) AS (
                SELECT membership.product_id,
                       membership.store_category_id,
                       membership.product_seller_id,
                       store_category.parent_id,
                       store_category.level,
                       store_category.scope = 'STORE'
                           AND store_category.seller_id = membership.product_seller_id
                           AND store_category.status = 'ACTIVE'
                           AND store_category.deleted_at IS NULL
                           AND store_category.level BETWEEN 1 AND :maxDepth,
                       ARRAY[store_category.id]::uuid[],
                       FALSE,
                       1
                FROM own_store_memberships membership
                JOIN catalog_svc.categories store_category
                    ON store_category.id = membership.store_category_id
                UNION ALL
                SELECT lineage.product_id,
                       lineage.store_category_id,
                       lineage.product_seller_id,
                       parent.parent_id,
                       parent.level,
                       lineage.lineage_valid
                           AND parent.scope = 'STORE'
                           AND parent.seller_id = lineage.product_seller_id
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.level = lineage.category_level - 1,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM store_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_store_memberships AS (
                SELECT DISTINCT product_id, store_category_id
                FROM store_lineage
                WHERE parent_id IS NULL
                  AND category_level = 1
                  AND lineage_valid
                  AND NOT has_cycle
            ),
            global_lineage (
                product_id, store_category_id, global_category_id,
                parent_id, category_level, lineage_valid, lineage_active,
                path, has_cycle, traversal_depth
            ) AS (
                SELECT membership.product_id,
                       membership.store_category_id,
                       membership.global_category_id,
                       global_category.parent_id,
                       global_category.level,
                       global_category.scope = 'GLOBAL'
                           AND global_category.seller_id IS NULL
                           AND global_category.level BETWEEN 1 AND :maxDepth,
                       global_category.status = 'ACTIVE'
                           AND global_category.deleted_at IS NULL,
                       ARRAY[global_category.id]::uuid[],
                       FALSE,
                       1
                FROM own_store_memberships membership
                JOIN catalog_svc.categories global_category
                    ON global_category.id = membership.global_category_id
                WHERE membership.mapping_present
                UNION ALL
                SELECT lineage.product_id,
                       lineage.store_category_id,
                       lineage.global_category_id,
                       parent.parent_id,
                       parent.level,
                       lineage.lineage_valid
                           AND parent.scope = 'GLOBAL'
                           AND parent.seller_id IS NULL
                           AND parent.level = lineage.category_level - 1,
                       lineage.lineage_active
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM global_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_active_global_mappings AS (
                SELECT DISTINCT product_id, store_category_id, global_category_id
                FROM global_lineage
                WHERE parent_id IS NULL
                  AND category_level = 1
                  AND lineage_valid
                  AND lineage_active
                  AND NOT has_cycle
            ),
            invalid_or_hidden_global_mappings AS (
                SELECT membership.product_id, membership.store_category_id
                FROM own_store_memberships membership
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM valid_active_global_mappings global_mapping
                    WHERE global_mapping.product_id = membership.product_id
                      AND global_mapping.store_category_id = membership.store_category_id
                )
            ),
            visible_own_store_memberships AS (
                SELECT DISTINCT membership.product_id,
                       membership.store_category_id,
                       global_mapping.global_category_id
                FROM own_store_memberships membership
                JOIN valid_store_memberships store_membership
                    ON store_membership.product_id = membership.product_id
                   AND store_membership.store_category_id = membership.store_category_id
                JOIN valid_active_global_mappings global_mapping
                    ON global_mapping.product_id = membership.product_id
                   AND global_mapping.store_category_id = membership.store_category_id
                WHERE membership.mapping_status = 'APPROVED'
            ),
            effective_public_products AS (
                SELECT p.id AS product_id
                FROM catalog_svc.products p
                WHERE p.status = 'ACTIVE'
                  AND p.deleted_at IS NULL
                  AND NOT EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_hide_states hide_state
                      WHERE hide_state.product_id = p.id
                        AND hide_state.is_hidden
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM invalid_or_hidden_global_mappings invalid_mapping
                      WHERE invalid_mapping.product_id = p.id
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM visible_own_store_memberships membership
                      WHERE membership.product_id = p.id
                  )
            )
            """;

    /**
     * Product-detail variant of {@link #EFFECTIVE_PUBLIC_PRODUCTS_CTE}.  It
     * requires {@code :productId} and {@code :maxDepth}.  The target Product
     * is restricted before the recursive relations are populated, while all
     * of that Product's direct OWN STORE memberships remain in scope.  The
     * latter is essential: any malformed or hidden GLOBAL mapping must still
     * veto the Product as a whole.
     */
    public static final String EFFECTIVE_PUBLIC_PRODUCT_BY_ID_CTE = """
            WITH RECURSIVE detail_product AS MATERIALIZED (
                SELECT p.id, p.seller_id, p.status, p.deleted_at
                FROM catalog_svc.products p
                WHERE p.id = :productId
            ),
            own_store_memberships (
                product_id, product_seller_id, store_category_id,
                global_category_id, mapping_status, mapping_present
            ) AS (
                SELECT pcm.product_id,
                       p.seller_id,
                       store_category.id,
                       mapping.global_category_id,
                       mapping.status,
                       mapping.store_category_id IS NOT NULL
                FROM detail_product p
                JOIN catalog_svc.product_category_memberships pcm ON pcm.product_id = p.id
                JOIN catalog_svc.categories store_category ON store_category.id = pcm.category_id
                LEFT JOIN catalog_svc.store_category_global_mappings mapping
                    ON mapping.store_category_id = store_category.id
                WHERE store_category.scope = 'STORE'
                  AND store_category.seller_id = p.seller_id
            ),
            store_lineage (
                product_id, store_category_id, product_seller_id,
                parent_id, category_level, lineage_valid, path,
                has_cycle, traversal_depth
            ) AS (
                SELECT membership.product_id,
                       membership.store_category_id,
                       membership.product_seller_id,
                       store_category.parent_id,
                       store_category.level,
                       store_category.scope = 'STORE'
                           AND store_category.seller_id = membership.product_seller_id
                           AND store_category.status = 'ACTIVE'
                           AND store_category.deleted_at IS NULL
                           AND store_category.level BETWEEN 1 AND :maxDepth,
                       ARRAY[store_category.id]::uuid[],
                       FALSE,
                       1
                FROM own_store_memberships membership
                JOIN catalog_svc.categories store_category
                    ON store_category.id = membership.store_category_id
                UNION ALL
                SELECT lineage.product_id,
                       lineage.store_category_id,
                       lineage.product_seller_id,
                       parent.parent_id,
                       parent.level,
                       lineage.lineage_valid
                           AND parent.scope = 'STORE'
                           AND parent.seller_id = lineage.product_seller_id
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.level = lineage.category_level - 1,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM store_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_store_memberships AS (
                SELECT DISTINCT product_id, store_category_id
                FROM store_lineage
                WHERE parent_id IS NULL
                  AND category_level = 1
                  AND lineage_valid
                  AND NOT has_cycle
            ),
            global_lineage (
                product_id, store_category_id, global_category_id,
                parent_id, category_level, lineage_valid, lineage_active,
                path, has_cycle, traversal_depth
            ) AS (
                SELECT membership.product_id,
                       membership.store_category_id,
                       membership.global_category_id,
                       global_category.parent_id,
                       global_category.level,
                       global_category.scope = 'GLOBAL'
                           AND global_category.seller_id IS NULL
                           AND global_category.level BETWEEN 1 AND :maxDepth,
                       global_category.status = 'ACTIVE'
                           AND global_category.deleted_at IS NULL,
                       ARRAY[global_category.id]::uuid[],
                       FALSE,
                       1
                FROM own_store_memberships membership
                JOIN catalog_svc.categories global_category
                    ON global_category.id = membership.global_category_id
                WHERE membership.mapping_present
                UNION ALL
                SELECT lineage.product_id,
                       lineage.store_category_id,
                       lineage.global_category_id,
                       parent.parent_id,
                       parent.level,
                       lineage.lineage_valid
                           AND parent.scope = 'GLOBAL'
                           AND parent.seller_id IS NULL
                           AND parent.level = lineage.category_level - 1,
                       lineage.lineage_active
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM global_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_active_global_mappings AS (
                SELECT DISTINCT product_id, store_category_id, global_category_id
                FROM global_lineage
                WHERE parent_id IS NULL
                  AND category_level = 1
                  AND lineage_valid
                  AND lineage_active
                  AND NOT has_cycle
            ),
            invalid_or_hidden_global_mappings AS (
                SELECT membership.product_id, membership.store_category_id
                FROM own_store_memberships membership
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM valid_active_global_mappings global_mapping
                    WHERE global_mapping.product_id = membership.product_id
                      AND global_mapping.store_category_id = membership.store_category_id
                )
            ),
            visible_own_store_memberships AS (
                SELECT DISTINCT membership.product_id,
                       membership.store_category_id,
                       global_mapping.global_category_id
                FROM own_store_memberships membership
                JOIN valid_store_memberships store_membership
                    ON store_membership.product_id = membership.product_id
                   AND store_membership.store_category_id = membership.store_category_id
                JOIN valid_active_global_mappings global_mapping
                    ON global_mapping.product_id = membership.product_id
                   AND global_mapping.store_category_id = membership.store_category_id
                WHERE membership.mapping_status = 'APPROVED'
            ),
            effective_public_products AS (
                SELECT p.id AS product_id
                FROM detail_product p
                WHERE p.status = 'ACTIVE'
                  AND p.deleted_at IS NULL
                  AND NOT EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_hide_states hide_state
                      WHERE hide_state.product_id = p.id
                        AND hide_state.is_hidden
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM invalid_or_hidden_global_mappings invalid_mapping
                      WHERE invalid_mapping.product_id = p.id
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM visible_own_store_memberships membership
                      WHERE membership.product_id = p.id
                  )
            )
            """;
}
