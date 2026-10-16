package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Repository
public class ProductSearchCustomRepositoryImpl implements ProductSearchCustomRepository {

    /**
     * A public category is one whose complete lineage reaches a root while
     * remaining ACTIVE, non-deleted, and in exactly one GLOBAL/STORE context.
     * The CTE intentionally starts from every category because unscoped Search
     * has no client-supplied scope context. Product eligibility is still tied
     * to its membership's category and (for STORE) to its seller.
     */
    private static final String PUBLIC_CATEGORY_CTE = """
            WITH RECURSIVE category_lineage (
                category_id, parent_id, category_scope, category_seller_id,
                category_level, path_public, path, has_cycle
            ) AS (
                SELECT c.id,
                       c.parent_id,
                       c.scope,
                       c.seller_id,
                       c.level,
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
                       lineage.category_level,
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
                SELECT DISTINCT category_id, category_scope, category_seller_id, category_level
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            category_descendants (category_id, category_scope, category_seller_id, category_level, path, has_cycle) AS (
                SELECT eligible.category_id,
                       eligible.category_scope,
                       eligible.category_seller_id,
                       eligible.category_level,
                       ARRAY[eligible.category_id]::uuid[],
                       FALSE
                FROM eligible_categories eligible
                WHERE eligible.category_id = CAST(:categoryId AS uuid)
                UNION ALL
                SELECT eligible.category_id,
                       eligible.category_scope,
                       eligible.category_seller_id,
                       eligible.category_level,
                       descendants.path || eligible.category_id,
                       eligible.category_id = ANY(descendants.path)
                FROM category_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = descendants.category_scope
                    AND child.seller_id IS NOT DISTINCT FROM descendants.category_seller_id
                JOIN eligible_categories eligible ON eligible.category_id = child.id
                    AND eligible.category_scope = descendants.category_scope
                    AND eligible.category_seller_id IS NOT DISTINCT FROM descendants.category_seller_id
                WHERE descendants.category_level < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            target_categories AS (
                SELECT DISTINCT category_id
                FROM category_descendants
                WHERE NOT has_cycle
            ),
            eligible_product_categories AS (
                SELECT pcm.product_id,
                       eligible.category_id,
                       eligible.category_scope,
                       eligible.category_seller_id,
                       eligible.category_level
                FROM catalog_svc.product_category_memberships pcm
                JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
            )
            """;

    private static final String PUBLIC_PRODUCT_FILTER = """
            WHERE p.status = 'ACTIVE'
              AND p.deleted_at IS NULL
              AND p.currency = :currency
              AND (CAST(:q AS varchar) IS NULL
                   OR catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
                   OR extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) >= 0.25
                   OR catalog_svc.f_unaccent(coalesce(p.description, '')) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%')
              AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (CAST(:isAuction AS boolean) IS NULL OR p.is_auction_enabled = CAST(:isAuction AS boolean))
              AND EXISTS (
                  SELECT 1
                  FROM eligible_product_categories eligible
                  WHERE eligible.product_id = p.id
                    AND (CAST(:categoryId AS uuid) IS NULL
                         OR eligible.category_id IN (SELECT category_id FROM target_categories))
                    AND (
                        eligible.category_scope = 'GLOBAL'
                        OR (eligible.category_scope = 'STORE'
                            AND eligible.category_seller_id = p.seller_id)
                    )
              )
            """;

    private static final String PUBLIC_CATEGORY_FOR_PRODUCTS_CTE = """
            WITH RECURSIVE category_lineage (
                category_id, parent_id, category_scope, category_seller_id,
                category_level, path_public, path, has_cycle
            ) AS (
                SELECT c.id,
                       c.parent_id,
                       c.scope,
                       c.seller_id,
                       c.level,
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
                       lineage.category_level,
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
                SELECT DISTINCT category_id, category_scope, category_seller_id, category_level
                FROM category_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            )
            """;

    @PersistenceContext
    private EntityManager entityManager;

    @Override
    @SuppressWarnings("unchecked")
    public Page<ProductJpaEntity> searchPublicProducts(
            SearchProductQuery query,
            int maxDepth,
            Pageable pageable
    ) {
        Map<String, Object> parameters = searchParameters(query, maxDepth);

        String countSql = PUBLIC_CATEGORY_CTE
                + "SELECT COUNT(DISTINCT p.id) FROM catalog_svc.products p "
                + PUBLIC_PRODUCT_FILTER;
        Query countQuery = entityManager.createNativeQuery(countSql);
        Map<String, Object> countParameters = new HashMap<>(parameters);
        countParameters.remove("sort");
        bind(countQuery, countParameters);
        long total = ((Number) countQuery.getSingleResult()).longValue();
        if (total == 0) {
            return new PageImpl<>(List.of(), pageable, 0);
        }

        String dataSql = PUBLIC_CATEGORY_CTE
                // Eligibility is expressed through EXISTS, so this query has
                // one row per product without PostgreSQL's DISTINCT/ORDER BY
                // restriction on relevance and price expressions.
                + "SELECT p.* FROM catalog_svc.products p "
                + PUBLIC_PRODUCT_FILTER
                + """
                  ORDER BY
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'RELEVANCE'
                              AND CAST(:q AS varchar) IS NOT NULL
                         THEN extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) * 3.0
                            + extensions.similarity(catalog_svc.f_unaccent(coalesce(p.description, '')), catalog_svc.f_unaccent(:q))
                    END DESC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'POPULAR' THEN p.is_auction_enabled END DESC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'PRICE_ASC' THEN p.display_price END ASC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'PRICE_DESC' THEN p.display_price END DESC,
                    p.created_at DESC,
                    p.id ASC
                  """;
        Query dataQuery = entityManager.createNativeQuery(dataSql, ProductJpaEntity.class);
        bind(dataQuery, parameters);
        dataQuery.setFirstResult((int) pageable.getOffset());
        dataQuery.setMaxResults(pageable.getPageSize());

        return new PageImpl<>(dataQuery.getResultList(), pageable, total);
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<ProductPublicCategoryRow> findPublicCategoriesForProducts(
            Collection<UUID> productIds,
            int maxDepth
    ) {
        if (productIds.isEmpty()) {
            return List.of();
        }
        String sql = PUBLIC_CATEGORY_FOR_PRODUCTS_CTE + """
                SELECT DISTINCT ON (pcm.product_id)
                       pcm.product_id AS product_id,
                       category.id AS category_id,
                       category.name AS category_name
                FROM catalog_svc.product_category_memberships pcm
                JOIN eligible_categories eligible ON eligible.category_id = pcm.category_id
                JOIN catalog_svc.categories category ON category.id = eligible.category_id
                JOIN catalog_svc.products p ON p.id = pcm.product_id
                WHERE pcm.product_id IN (:productIds)
                  AND (
                      eligible.category_scope = 'GLOBAL'
                      OR (eligible.category_scope = 'STORE'
                          AND eligible.category_seller_id = p.seller_id)
                  )
                ORDER BY pcm.product_id,
                         CASE WHEN eligible.category_scope = 'GLOBAL' THEN 0 ELSE 1 END,
                         eligible.category_level DESC,
                         eligible.category_id ASC
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql);
        nativeQuery.setParameter("productIds", productIds);
        nativeQuery.setParameter("maxDepth", maxDepth);
        List<Object[]> rows = nativeQuery.getResultList();
        return rows.stream()
                .map(row -> new ProductPublicCategoryRow(
                        (UUID) row[0],
                        (UUID) row[1],
                        (String) row[2]
                ))
                .toList();
    }

    private Map<String, Object> searchParameters(SearchProductQuery query, int maxDepth) {
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("maxDepth", maxDepth);
        parameters.put("categoryId", query.categoryId());
        parameters.put("q", query.q());
        parameters.put("minPrice", query.minPrice());
        parameters.put("maxPrice", query.maxPrice());
        parameters.put("condition", query.condition() == null ? null : query.condition().name());
        parameters.put("isAuction", query.isAuction());
        parameters.put("sort", query.sort());
        parameters.put("currency", ProductCurrencyPolicy.VND);
        return parameters;
    }

    private void bind(Query query, Map<String, Object> parameters) {
        parameters.forEach(query::setParameter);
    }
}
