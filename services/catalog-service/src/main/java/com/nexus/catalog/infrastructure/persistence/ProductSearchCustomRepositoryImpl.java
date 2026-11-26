package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
        boolean hasQuery = query.q() != null && !query.q().isBlank();
        boolean hasCategory = query.categoryId() != null;

        String cte = hasCategory ? PUBLIC_SEARCH_CTE : PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE;

        StringBuilder filterBuilder = new StringBuilder();
        filterBuilder.append(" JOIN effective_public_products visible ON visible.product_id = p.id ");
        filterBuilder.append(" WHERE p.currency = :currency ");

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("maxDepth", maxDepth);
        parameters.put("currency", ProductCurrencyPolicy.VND);

        if (hasQuery) {
            filterBuilder.append("""
              AND (catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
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
            """);
            parameters.put("q", query.q().trim());
        }

        if (query.minPrice() != null) {
            filterBuilder.append(" AND p.display_price >= :minPrice ");
            parameters.put("minPrice", query.minPrice());
        }

        if (query.maxPrice() != null) {
            filterBuilder.append(" AND p.display_price <= :maxPrice ");
            parameters.put("maxPrice", query.maxPrice());
        }

        if (query.condition() != null) {
            filterBuilder.append(" AND p.condition = :condition ");
            parameters.put("condition", query.condition().name());
        }

        if (query.isAuction() != null) {
            filterBuilder.append(" AND p.is_auction_enabled = :isAuction ");
            parameters.put("isAuction", query.isAuction());
        }

        if (query.brand() != null && !query.brand().isBlank()) {
            filterBuilder.append("""
              AND (
                  p.name ILIKE '%%' || :brand || '%%'
                  OR EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_attribute_values pav
                      WHERE pav.product_id = p.id
                        AND pav.value ILIKE '%%' || :brand || '%%'
                  )
              )
            """);
            parameters.put("brand", query.brand().trim());
        }

        if (query.sellerId() != null) {
            filterBuilder.append(" AND p.seller_id = :sellerId ");
            parameters.put("sellerId", query.sellerId());
        }

        if (hasCategory) {
            filterBuilder.append("""
              AND EXISTS (
                  SELECT 1
                  FROM visible_own_store_memberships membership
                  JOIN selected_global_categories selected
                    ON selected.category_id = membership.global_category_id
                  WHERE membership.product_id = p.id
              )
            """);
            parameters.put("categoryId", query.categoryId());
        }

        StringBuilder orderBuilder = new StringBuilder(" ORDER BY ");
        String sortOption = query.sort() != null ? query.sort().toUpperCase(java.util.Locale.ROOT) : "NEWEST";
        if ("RELEVANCE".equals(sortOption) && hasQuery) {
            orderBuilder.append("""
              (CASE WHEN catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%' THEN 10.0 ELSE 0.0 END)
                 + (CASE WHEN REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') <> ''
                              AND REGEXP_REPLACE(catalog_svc.f_unaccent(p.name), '[-_./ ]', '', 'g')
                                    ILIKE '%%' || REGEXP_REPLACE(catalog_svc.f_unaccent(:q), '[-_./ ]', '', 'g') || '%%'
                         THEN 8.0 ELSE 0.0 END)
                 + extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) * 5.0
                 + extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) * 3.0
                 + extensions.similarity(catalog_svc.f_unaccent(coalesce(p.description, '')), catalog_svc.f_unaccent(:q))
                 + (CASE WHEN p.is_auction_enabled THEN 4.0 ELSE 0.0 END)
                 + (CASE WHEN EXISTS (SELECT 1 FROM catalog_svc.product_variants pv WHERE pv.product_id = p.id AND pv.status = 'ACTIVE' AND pv.deleted_at IS NULL) THEN 2.0 ELSE 0.0 END)
              DESC,
            """);
        } else if ("POPULAR".equals(sortOption)) {
            orderBuilder.append(" p.is_auction_enabled DESC, ");
        } else if ("PRICE_ASC".equals(sortOption)) {
            orderBuilder.append(" p.display_price ASC, ");
        } else if ("PRICE_DESC".equals(sortOption)) {
            orderBuilder.append(" p.display_price DESC, ");
        }
        orderBuilder.append(" p.created_at DESC, p.id ASC ");

        String dataSql = cte + " SELECT p.* FROM catalog_svc.products p " + filterBuilder + orderBuilder;
        Query dataQuery = entityManager.createNativeQuery(dataSql, ProductJpaEntity.class);
        bind(dataQuery, parameters);
        dataQuery.setFirstResult((int) pageable.getOffset());
        dataQuery.setMaxResults(pageable.getPageSize());

        @SuppressWarnings("unchecked")
        List<ProductJpaEntity> results = dataQuery.getResultList();

        // Short-circuit: If first page returns fewer items than pageSize,
        // the total is known (results.size()), avoiding the COUNT query.
        if (pageable.getOffset() == 0 && results.size() < pageable.getPageSize()) {
            return new PageImpl<>(results, pageable, results.size());
        }

        String countSql = cte + " SELECT COUNT(DISTINCT p.id) FROM catalog_svc.products p " + filterBuilder;
        Query countQuery = entityManager.createNativeQuery(countSql);
        bind(countQuery, parameters);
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

    @Override
    @SuppressWarnings("unchecked")
    public List<String> findSuggestedKeywords(String query, int limit) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                SELECT DISTINCT p.name
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                WHERE catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
                   OR extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) >= 0.35
                ORDER BY p.name ASC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql);
        nativeQuery.setParameter("q", query.trim());
        nativeQuery.setParameter("limit", limit);
        nativeQuery.setParameter("maxDepth", CategoryHierarchyPolicy.maxDepth());
        return nativeQuery.getResultList();
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<ProductJpaEntity> findAutocompleteProducts(String query, int limit) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                SELECT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                WHERE (catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%'
                   OR extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) >= 0.3)
                ORDER BY (CASE WHEN catalog_svc.f_unaccent(p.name) ILIKE '%%' || catalog_svc.f_unaccent(:q) || '%%' THEN 10.0 ELSE 0.0 END)
                         + extensions.word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) * 5.0
                         + (CASE WHEN p.is_auction_enabled THEN 2.0 ELSE 0.0 END) DESC,
                         p.created_at DESC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql, ProductJpaEntity.class);
        nativeQuery.setParameter("q", query.trim());
        nativeQuery.setParameter("limit", limit);
        nativeQuery.setParameter("maxDepth", CategoryHierarchyPolicy.maxDepth());
        return nativeQuery.getResultList();
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<ProductJpaEntity> findSimilarProducts(UUID productId, int limit) {
        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                , target_product AS (
                    SELECT p.id, p.category_id, p.display_price, p.condition
                    FROM catalog_svc.products p
                    WHERE p.id = :productId
                )
                SELECT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                JOIN target_product t ON (
                    p.id <> t.id
                    AND p.category_id = t.category_id
                    AND p.condition = t.condition
                )
                ORDER BY
                    (CASE WHEN p.display_price BETWEEN 0.7 * t.display_price AND 1.3 * t.display_price THEN 100.0 ELSE 0.0 END)
                    - ABS(p.display_price - t.display_price) DESC,
                    p.created_at DESC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql, ProductJpaEntity.class);
        nativeQuery.setParameter("productId", productId);
        nativeQuery.setParameter("limit", limit);
        nativeQuery.setParameter("maxDepth", CategoryHierarchyPolicy.maxDepth());
        return nativeQuery.getResultList();
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<ProductJpaEntity> findCompatibleProducts(UUID productId, int limit) {
        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                , target_product AS (
                    SELECT p.id, p.category_id, p.display_price
                    FROM catalog_svc.products p
                    WHERE p.id = :productId
                )
                SELECT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                JOIN target_product t ON (
                    p.id <> t.id
                    AND p.category_id <> t.category_id
                )
                ORDER BY
                    (CASE WHEN catalog_svc.f_unaccent(p.name) ~* '(op|bao da|sac|cap|day|strap|hop|case|phu kien|lot|cover|dock|stand|mouse|clean)' THEN 20.0 ELSE 0.0 END)
                    + (CASE WHEN p.display_price <= t.display_price THEN 10.0 ELSE 0.0 END)
                    + (CASE WHEN p.is_auction_enabled THEN 2.0 ELSE 0.0 END) DESC,
                    p.created_at DESC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql, ProductJpaEntity.class);
        nativeQuery.setParameter("productId", productId);
        nativeQuery.setParameter("limit", limit);
        nativeQuery.setParameter("maxDepth", CategoryHierarchyPolicy.maxDepth());
        return nativeQuery.getResultList();
    }

    private void bind(Query query, Map<String, Object> parameters) {
        parameters.forEach(query::setParameter);
    }
}
