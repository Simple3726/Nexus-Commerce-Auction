package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.hibernate.type.StandardBasicTypes;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

@Repository
public class ProductSearchCustomRepositoryImpl implements ProductSearchCustomRepository {

    /**
     * Marketplace Search is GLOBAL-only.  Category filtering therefore walks
     * a selected GLOBAL public subtree and compares it with approved mapping
     * targets, rather than reading legacy direct Product-to-GLOBAL links.
     */
    private static final String PUBLIC_SEARCH_CTE = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
            , selected_global_lineage (parent_id, path_public, path, has_cycle, traversal_depth) AS (
                SELECT category.parent_id,
                       category.status = 'ACTIVE' AND category.deleted_at IS NULL,
                       ARRAY[category.id]::uuid[],
                       FALSE,
                       1
                FROM catalog_svc.categories category
                WHERE category.id = CAST(:categoryId AS uuid)
                  AND category.scope = 'GLOBAL'
                  AND category.seller_id IS NULL
                UNION ALL
                SELECT parent.parent_id,
                       lineage.path_public
                           AND parent.status = 'ACTIVE'
                           AND parent.deleted_at IS NULL
                           AND parent.scope = 'GLOBAL'
                           AND parent.seller_id IS NULL,
                       lineage.path || parent.id,
                       parent.id = ANY(lineage.path),
                       lineage.traversal_depth + 1
                FROM selected_global_lineage lineage
                JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
                WHERE lineage.parent_id IS NOT NULL
                  AND lineage.path_public
                  AND NOT lineage.has_cycle
                  AND lineage.traversal_depth < :maxDepth
            ),
            valid_selected_global_category AS (
                SELECT 1
                FROM selected_global_lineage
                WHERE parent_id IS NULL
                  AND path_public
                  AND NOT has_cycle
            ),
            selected_global_descendants (category_id, category_level, path, has_cycle) AS (
                SELECT category.id,
                       category.level,
                       ARRAY[category.id]::uuid[],
                       FALSE
                FROM catalog_svc.categories category
                WHERE category.id = CAST(:categoryId AS uuid)
                  AND category.scope = 'GLOBAL'
                  AND category.seller_id IS NULL
                  AND category.status = 'ACTIVE'
                  AND category.deleted_at IS NULL
                  AND EXISTS (SELECT 1 FROM valid_selected_global_category)
                UNION ALL
                SELECT child.id,
                       child.level,
                       descendants.path || child.id,
                       child.id = ANY(descendants.path)
                FROM selected_global_descendants descendants
                JOIN catalog_svc.categories child ON child.parent_id = descendants.category_id
                    AND child.scope = 'GLOBAL'
                    AND child.seller_id IS NULL
                    AND child.status = 'ACTIVE'
                    AND child.deleted_at IS NULL
                WHERE descendants.category_level < :maxDepth
                  AND NOT descendants.has_cycle
            ),
            selected_global_categories AS (
                SELECT DISTINCT category_id
                FROM selected_global_descendants
                WHERE NOT has_cycle
            )
            """;

    private static final String PUBLIC_PRODUCT_FILTER = """
            JOIN effective_public_products visible ON visible.product_id = p.id
            WHERE p.currency = :currency
              AND (CAST(:q AS varchar) IS NULL
                   OR catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
                   OR (REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') <> ''
                       AND REGEXP_REPLACE(catalog_svc.f_unaccent(p.name), '[-_./ ]', '', 'g')
                             ILIKE '%%' || REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') || '%%')
                   OR to_tsvector('simple', catalog_svc.f_unaccent(p.name) || ' ' || coalesce(catalog_svc.f_unaccent(p.description), ''))
                        @@ plainto_tsquery('simple', catalog_svc.f_unaccent(:q))
                   OR extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) >= 0.35
                   OR extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) >= 0.25
                   OR catalog_svc.f_unaccent(coalesce(p.description, '')) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
                   OR (REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') <> ''
                       AND REGEXP_REPLACE(catalog_svc.f_unaccent(coalesce(p.description, '')), '[-_./ ]', '', 'g')
                             ILIKE '%%' || REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') || '%%')
                   OR EXISTS (
                       SELECT 1
                       FROM catalog_svc.product_variants pv
                       WHERE pv.product_id = p.id
                         AND pv.deleted_at IS NULL
                         AND (
                             pv.sku ILIKE '%%' || :q || '%%'
                             OR (REGEXP_REPLACE(:q, '[-_./ ]', '', 'g') <> ''
                                 AND REGEXP_REPLACE(pv.sku, '[-_./ ]', '', 'g')
                                       ILIKE '%%' || REGEXP_REPLACE(:q, '[-_./ ]', '', 'g') || '%%')
                         )
                   ))
              AND (CAST(:minPrice AS numeric) IS NULL OR p.display_price >= CAST(:minPrice AS numeric))
              AND (CAST(:maxPrice AS numeric) IS NULL OR p.display_price <= CAST(:maxPrice AS numeric))
              AND (CAST(:condition AS varchar) IS NULL OR p.condition = CAST(:condition AS varchar))
              AND (CAST(:isAuction AS boolean) IS NULL OR p.is_auction_enabled = CAST(:isAuction AS boolean))
              AND (CAST(:categoryId AS uuid) IS NULL OR EXISTS (
                  SELECT 1
                  FROM visible_own_store_memberships membership
                  JOIN selected_global_categories selected
                    ON selected.category_id = membership.global_category_id
                  WHERE membership.product_id = p.id
              ))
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
        String dataSql = PUBLIC_SEARCH_CTE
                + "SELECT p.* FROM catalog_svc.products p "
                + PUBLIC_PRODUCT_FILTER
                + """
                  ORDER BY
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'RELEVANCE'
                              AND CAST(:q AS varchar) IS NOT NULL
                         THEN (CASE WHEN catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%' THEN 10.0 ELSE 0.0 END)
                            + (CASE WHEN REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') <> ''
                                         AND REGEXP_REPLACE(catalog_svc.f_unaccent(p.name), '[-_./ ]', '', 'g')
                                               ILIKE '%%' || REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') || '%%'
                                    THEN 8.0 ELSE 0.0 END)
                            + extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) * 5.0
                            + extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) * 3.0
                            + extensions.similarity(catalog_svc.f_unaccent(coalesce(p.description, '')), catalog_svc.f_unaccent(:q))
                    END DESC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'POPULAR' THEN p.is_auction_enabled END DESC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'PRICE_ASC' THEN p.display_price END ASC,
                    CASE WHEN UPPER(CAST(:sort AS varchar)) = 'PRICE_DESC' THEN p.display_price END DESC,
                    p.created_at DESC,
                    p.id ASC
                  """;
        Query dataQuery = entityManager.createNativeQuery(dataSql, ProductJpaEntity.class);
        bindSearchParameters(dataQuery, query, maxDepth, true);
        dataQuery.setFirstResult((int) pageable.getOffset());
        dataQuery.setMaxResults(pageable.getPageSize());

        List<ProductJpaEntity> results = dataQuery.getResultList();
        if (pageable.getOffset() == 0 && results.size() < pageable.getPageSize()) {
            return new PageImpl<>(results, pageable, results.size());
        }

        String countSql = PUBLIC_SEARCH_CTE
                + "SELECT COUNT(DISTINCT p.id) FROM catalog_svc.products p "
                + PUBLIC_PRODUCT_FILTER;
        Query countQuery = entityManager.createNativeQuery(countSql);
        bindSearchParameters(countQuery, query, maxDepth, false);
        long total = ((Number) countQuery.getSingleResult()).longValue();

        return new PageImpl<>(results, pageable, total);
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
        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                SELECT DISTINCT ON (membership.product_id)
                       membership.product_id AS product_id,
                       global_category.id AS category_id,
                       global_category.name AS category_name
                FROM visible_own_store_memberships membership
                JOIN effective_public_products visible ON visible.product_id = membership.product_id
                JOIN catalog_svc.categories global_category
                    ON global_category.id = membership.global_category_id
                WHERE membership.product_id IN (:productIds)
                ORDER BY membership.product_id,
                         global_category.level DESC,
                         global_category.id ASC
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

    private void bindSearchParameters(
            Query query,
            SearchProductQuery searchQuery,
            int maxDepth,
            boolean includeSort
    ) {
        org.hibernate.query.Query<?> hibernateQuery = query.unwrap(org.hibernate.query.Query.class);
        hibernateQuery.setParameter("maxDepth", maxDepth, StandardBasicTypes.INTEGER);
        hibernateQuery.setParameter("categoryId", searchQuery.categoryId(), StandardBasicTypes.UUID);
        hibernateQuery.setParameter("q", searchQuery.q(), StandardBasicTypes.STRING);
        hibernateQuery.setParameter("minPrice", searchQuery.minPrice(), StandardBasicTypes.BIG_DECIMAL);
        hibernateQuery.setParameter("maxPrice", searchQuery.maxPrice(), StandardBasicTypes.BIG_DECIMAL);
        hibernateQuery.setParameter(
                "condition",
                searchQuery.condition() == null ? null : searchQuery.condition().name(),
                StandardBasicTypes.STRING
        );
        hibernateQuery.setParameter("isAuction", searchQuery.isAuction(), StandardBasicTypes.BOOLEAN);
        hibernateQuery.setParameter("currency", ProductCurrencyPolicy.VND, StandardBasicTypes.STRING);
        if (includeSort) {
            hibernateQuery.setParameter("sort", searchQuery.sort(), StandardBasicTypes.STRING);
        }
    }
}
