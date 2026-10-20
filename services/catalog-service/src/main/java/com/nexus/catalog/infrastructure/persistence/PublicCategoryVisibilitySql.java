package com.nexus.catalog.infrastructure.persistence;

/** PostgreSQL CTE shared by public STORE Category navigation queries. */
public final class PublicCategoryVisibilitySql {

    private PublicCategoryVisibilitySql() {
    }

    /**
     * Requires a {@code :maxDepth} parameter and yields STORE Category IDs
     * whose current mapping is APPROVED and whose GLOBAL target lineage is
     * ACTIVE, non-deleted, context-correct and acyclic.
     */
    public static final String PUBLIC_STORE_CATEGORY_CTE = """
            WITH RECURSIVE global_mapping_lineage (
                store_category_id, parent_id, category_level,
                lineage_valid, lineage_active, path, has_cycle,
                traversal_depth
            ) AS (
                SELECT mapping.store_category_id,
                       global_category.parent_id,
                       global_category.level,
                       mapping.status = 'APPROVED'
                           AND store_category.scope = 'STORE'
                           AND store_category.seller_id IS NOT NULL
                           AND global_category.scope = 'GLOBAL'
                           AND global_category.seller_id IS NULL
                           AND global_category.level BETWEEN 1 AND :maxDepth,
                       global_category.status = 'ACTIVE'
                           AND global_category.deleted_at IS NULL,
                       ARRAY[global_category.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.store_category_global_mappings mapping
                JOIN catalog_svc.categories store_category
                    ON store_category.id = mapping.store_category_id
                JOIN catalog_svc.categories global_category
                    ON global_category.id = mapping.global_category_id
                UNION ALL
                SELECT lineage.store_category_id,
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
                FROM global_mapping_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            public_store_categories AS (
                SELECT DISTINCT store_category_id
                FROM global_mapping_lineage
                WHERE parent_id IS NULL
                  AND category_level = 1
                  AND lineage_valid
                  AND lineage_active
                  AND NOT has_cycle
            )
            """;
}
