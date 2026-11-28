package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

@Repository
public class ProductSearchCustomRepositoryImpl implements ProductSearchCustomRepository {

    private static final int MIN_FUZZY_QUERY_LENGTH = 5;
    private static final int MIN_COMPACT_NAME_LENGTH = 5;
    private static final int MIN_COMPACT_SKU_LENGTH = 3;
    private static final int MIN_DESCRIPTION_MATCH_LENGTH = 3;
    private static final int MAX_TOKEN_CLAUSES = 8;
    private static final double SINGLE_TOKEN_STRICT_SIMILARITY_THRESHOLD = 0.60;
    private static final double MULTI_TOKEN_STRICT_SIMILARITY_THRESHOLD = 0.65;
    private static final Pattern COMBINING_DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]+");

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

    @PersistenceContext
    private EntityManager entityManager;

    private record NormalizedSearchTerms(
            String rawQuery,
            String escapedRawLike,
            String normPhrase,
            String compactQuery,
            List<String> tokens,
            boolean fuzzyEligible,
            double strictSimilarityThreshold
    ) {
        static NormalizedSearchTerms from(String query) {
            String raw = Normalizer.normalize(query, Normalizer.Form.NFC)
                    .trim()
                    .replaceAll("\\s+", " ");
            String escapedRawLike = escapeLike(raw);
            String ascii = stripVietnameseAccents(raw).toLowerCase(Locale.ROOT);
            String normPhrase = NON_ALNUM.matcher(ascii).replaceAll(" ").trim();
            String compact = NON_ALNUM.matcher(ascii).replaceAll("");
            List<String> tokens = normPhrase.isEmpty()
                    ? List.of()
                    : Arrays.stream(normPhrase.split("\\s+"))
                            .filter(t -> !t.isEmpty())
                            .limit(MAX_TOKEN_CLAUSES)
                            .toList();
            boolean isMultiToken = tokens.size() > 1;
            boolean fuzzyEligible = normPhrase.length() >= MIN_FUZZY_QUERY_LENGTH;
            double threshold = isMultiToken
                    ? MULTI_TOKEN_STRICT_SIMILARITY_THRESHOLD
                    : SINGLE_TOKEN_STRICT_SIMILARITY_THRESHOLD;
            return new NormalizedSearchTerms(raw, escapedRawLike, normPhrase, compact, tokens, fuzzyEligible, threshold);
        }

        private static String stripVietnameseAccents(String input) {
            String replaced = input.replace('đ', 'd').replace('Đ', 'D');
            String nfd = Normalizer.normalize(replaced, Normalizer.Form.NFD);
            return COMBINING_DIACRITICS.matcher(nfd).replaceAll("");
        }

        private static String escapeLike(String input) {
            return input.replace("\\", "\\\\")
                    .replace("%", "\\%")
                    .replace("_", "\\_");
        }
    }

    private String buildNameEligibilityPredicate(NormalizedSearchTerms terms, Map<String, Object> parameters) {
        parameters.put("qLike", terms.escapedRawLike());

        if (terms.normPhrase().isEmpty()) {
            return " (catalog_svc.f_unaccent(p.name) ILIKE '%' || catalog_svc.f_unaccent(:qLike) || '%' ESCAPE '\\') ";
        }

        parameters.put("normPhrase", terms.normPhrase());
        StringBuilder predicate = new StringBuilder();
        predicate.append(" ( ");
        // Tier 1 & 2: GIN-indexable ILIKE prefilter + word-boundary phrase/prefix check on product name
        predicate.append("""
                (catalog_svc.f_unaccent(p.name) ILIKE '%' || catalog_svc.f_unaccent(:qLike) || '%' ESCAPE '\\'
                 AND (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g') || ' ')
                      LIKE '% ' || :normPhrase || '%')
                """);

        // Tier 2b: Multi-token word-boundary coverage (e.g. non-adjacent tokens in product name)
        if (terms.tokens().size() >= 2) {
            predicate.append(" OR (");
            for (int i = 0; i < terms.tokens().size(); i++) {
                if (i > 0) {
                    predicate.append(" AND ");
                }
                String paramName = "tok" + i;
                parameters.put(paramName, terms.tokens().get(i));
                predicate.append(" (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g') || ' ') LIKE '% ' || :")
                        .append(paramName)
                        .append(" || '%' ");
            }
            predicate.append(") ");
        }

        // Tier 2c: Compact alphanumeric match for space-omitted or space-split inputs (e.g. dongh -> dongho, vin tage -> vintage)
        if (terms.compactQuery().length() >= MIN_COMPACT_NAME_LENGTH) {
            parameters.put("compactQ", terms.compactQuery());
            predicate.append("""
                    OR REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', '', 'g')
                         LIKE '%' || :compactQ || '%'
                    """);
        }

        // Tier 3: Controlled GIN-accelerated fuzzy match via strict_word_similarity (disabled for short queries < 5 chars)
        if (terms.fuzzyEligible()) {
            parameters.put("q", terms.rawQuery());
            parameters.put("fuzzyThreshold", terms.strictSimilarityThreshold());
            predicate.append("""
                    OR (catalog_svc.f_unaccent(:q) OPERATOR(extensions.<<%) catalog_svc.f_unaccent(p.name)
                        AND extensions.strict_word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) >= :fuzzyThreshold)
                    """);
        }

        predicate.append(" ) ");
        return predicate.toString();
    }

    private String buildNameTierExpression(NormalizedSearchTerms terms) {
        if (terms.normPhrase().isEmpty()) {
            return " (CASE WHEN LOWER(catalog_svc.f_unaccent(p.name)) = LOWER(catalog_svc.f_unaccent(:q)) THEN 1 ELSE 5 END) ";
        }
        return """
                (CASE
                    WHEN TRIM(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g')) = :normPhrase THEN 1
                    WHEN TRIM(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g')) LIKE :normPhrase || '%' THEN 2
                    WHEN (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g') || ' ') LIKE '% ' || :normPhrase || ' %' THEN 3
                    WHEN (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g') || ' ') LIKE '% ' || :normPhrase || '%' THEN 4
                    ELSE 5
                END)
                """;
    }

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

        NormalizedSearchTerms terms = null;
        if (hasQuery) {
            terms = NormalizedSearchTerms.from(query.q());
            filterBuilder.append(" AND ( ");
            filterBuilder.append(buildNameEligibilityPredicate(terms, parameters));

            // Full-text AND-token search across name + description (requires all tokens to appear)
            if (!terms.normPhrase().isEmpty()) {
                filterBuilder.append("""
                        OR to_tsvector('simple', catalog_svc.f_unaccent(p.name) || ' ' || coalesce(catalog_svc.f_unaccent(p.description), ''))
                             @@ plainto_tsquery('simple', :normPhrase)
                        """);
            }

            // Controlled word-boundary match on description (no fuzzy trigram on description)
            if (terms.normPhrase().length() >= MIN_DESCRIPTION_MATCH_LENGTH) {
                filterBuilder.append("""
                        OR (p.description IS NOT NULL
                            AND catalog_svc.f_unaccent(p.description) ILIKE '%' || catalog_svc.f_unaccent(:qLike) || '%' ESCAPE '\\'
                            AND (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.description)), '[^a-z0-9]+', ' ', 'g') || ' ')
                                 LIKE '% ' || :normPhrase || '%')
                        """);
            }

            // SKU exact / compact match on active/non-deleted variants
            filterBuilder.append("""
                    OR EXISTS (
                        SELECT 1
                        FROM catalog_svc.product_variants pv
                        WHERE pv.product_id = p.id
                          AND pv.deleted_at IS NULL
                          AND (
                              pv.sku ILIKE '%' || :qLike || '%' ESCAPE '\\'
                    """);
            if (terms.compactQuery().length() >= MIN_COMPACT_SKU_LENGTH) {
                parameters.put("compactSkuQ", terms.compactQuery());
                filterBuilder.append("""
                              OR REGEXP_REPLACE(LOWER(pv.sku), '[^a-z0-9]+', '', 'g')
                                   LIKE '%' || :compactSkuQ || '%'
                        """);
            }
            filterBuilder.append(" ) ) ) ");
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
                  catalog_svc.f_unaccent(p.name) ILIKE '%' || catalog_svc.f_unaccent(:brandLike) || '%' ESCAPE '\\'
                  OR EXISTS (
                      SELECT 1
                      FROM catalog_svc.product_attribute_values pav
                      WHERE pav.product_id = p.id
                        AND catalog_svc.f_unaccent(pav.value) ILIKE '%' || catalog_svc.f_unaccent(:brandLike) || '%' ESCAPE '\\'
                  )
              )
            """);
            parameters.put("brandLike", NormalizedSearchTerms.escapeLike(query.brand().trim()));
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
                  WHERE membership.product_id = p.id
                    AND (
                        EXISTS (
                            SELECT 1
                            FROM selected_global_categories selected
                            WHERE selected.category_id = membership.global_category_id
                        )
                        OR (
                            EXISTS (
                                SELECT 1
                                FROM selected_global_lineage lineage
                                WHERE lineage.path_public
                                  AND NOT lineage.has_cycle
                                  AND membership.global_category_id = ANY(lineage.path)
                            )
                            AND EXISTS (
                                SELECT 1
                                FROM catalog_svc.categories target_cat
                                WHERE target_cat.id = CAST(:categoryId AS uuid)
                                  AND target_cat.level >= 2
                                  AND LENGTH(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(target_cat.name)), '[^a-z0-9]+', '', 'g')) >= 3
                                  AND (
                                      (' ' || REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(p.name)), '[^a-z0-9]+', ' ', 'g') || ' ')
                                          LIKE '% ' || TRIM(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(target_cat.name)), '[^a-z0-9]+', ' ', 'g')) || ' %'
                                      OR EXISTS (
                                          SELECT 1
                                          FROM catalog_svc.product_attribute_values pav
                                          WHERE pav.product_id = p.id
                                            AND TRIM(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(pav.value)), '[^a-z0-9]+', ' ', 'g'))
                                                = TRIM(REGEXP_REPLACE(LOWER(catalog_svc.f_unaccent(target_cat.name)), '[^a-z0-9]+', ' ', 'g'))
                                      )
                                  )
                            )
                        )
                    )
              )
            """);
            parameters.put("categoryId", query.categoryId());
        }

        if (query.domainType() != null) {
            filterBuilder.append("""
              AND EXISTS (
                  SELECT 1
                  FROM visible_own_store_memberships membership
                  JOIN catalog_svc.categories mapped_global
                    ON mapped_global.id = membership.global_category_id
                  LEFT JOIN catalog_svc.categories mapped_parent
                    ON mapped_parent.id = mapped_global.parent_id
                  LEFT JOIN catalog_svc.categories mapped_grandparent
                    ON mapped_grandparent.id = mapped_parent.parent_id
                  JOIN catalog_svc.categories store_cat
                    ON store_cat.id = membership.store_category_id
                  WHERE membership.product_id = p.id
                    AND (
                        mapped_global.domain_type = :domainType
                        OR mapped_parent.domain_type = :domainType
                        OR mapped_grandparent.domain_type = :domainType
                        OR store_cat.domain_type = :domainType
                    )
              )
            """);
            parameters.put("domainType", query.domainType().name());
        }

        Map<String, Object> dataParameters = new HashMap<>(parameters);
        StringBuilder orderBuilder = new StringBuilder(" ORDER BY ");
        String sortOption = query.sort() != null ? query.sort().toUpperCase(java.util.Locale.ROOT) : "NEWEST";
        if ("RELEVANCE".equals(sortOption) && hasQuery) {
            dataParameters.put("q", terms.rawQuery());
            orderBuilder.append(" ")
                    .append(buildNameTierExpression(terms))
                    .append(" ASC, ")
                    .append("""
                      (extensions.strict_word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) * 5.0
                       + extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:q)) * 2.0
                       + (CASE WHEN p.is_auction_enabled THEN 1.5 ELSE 0.0 END)
                       + (CASE WHEN EXISTS (SELECT 1 FROM catalog_svc.product_variants pv WHERE pv.product_id = p.id AND pv.status = 'ACTIVE' AND pv.deleted_at IS NULL) THEN 1.0 ELSE 0.0 END))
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
        bind(dataQuery, dataParameters);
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
                       global_category.name AS category_name,
                       global_category.slug AS category_slug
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
                        (String) row[2],
                        (String) row[3]
                ))
                .toList();
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<String> findSuggestedKeywords(String query, int limit) {
        if (query == null || query.isBlank() || limit <= 0) {
            return List.of();
        }
        NormalizedSearchTerms terms = NormalizedSearchTerms.from(query);
        if (terms.rawQuery().isEmpty()) {
            return List.of();
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("maxDepth", CategoryHierarchyPolicy.maxDepth());
        parameters.put("currency", ProductCurrencyPolicy.VND);
        parameters.put("limit", limit);
        parameters.put("q", terms.rawQuery());

        String eligibility = buildNameEligibilityPredicate(terms, parameters);
        String tierExpr = buildNameTierExpression(terms);

        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                SELECT ranked.name
                FROM (
                    SELECT p.name,
                           MIN(""" + tierExpr + """
                           ) AS best_tier,
                           MAX(extensions.strict_word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name))) AS best_score
                    FROM catalog_svc.products p
                    JOIN effective_public_products visible ON visible.product_id = p.id
                    WHERE p.currency = :currency
                      AND """ + eligibility + """
                    GROUP BY p.name
                ) ranked
                ORDER BY ranked.best_tier ASC,
                         ranked.best_score DESC,
                         ranked.name ASC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql);
        bind(nativeQuery, parameters);
        return nativeQuery.getResultList();
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<ProductJpaEntity> findAutocompleteProducts(String query, int limit) {
        if (query == null || query.isBlank() || limit <= 0) {
            return List.of();
        }
        NormalizedSearchTerms terms = NormalizedSearchTerms.from(query);
        if (terms.rawQuery().isEmpty()) {
            return List.of();
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("maxDepth", CategoryHierarchyPolicy.maxDepth());
        parameters.put("currency", ProductCurrencyPolicy.VND);
        parameters.put("limit", limit);
        parameters.put("q", terms.rawQuery());

        String eligibility = buildNameEligibilityPredicate(terms, parameters);
        String tierExpr = buildNameTierExpression(terms);

        String sql = PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                SELECT p.*
                FROM catalog_svc.products p
                JOIN effective_public_products visible ON visible.product_id = p.id
                WHERE p.currency = :currency
                  AND """ + eligibility + """
                ORDER BY """ + tierExpr + """
                         ASC,
                         extensions.strict_word_similarity(catalog_svc.f_unaccent(:q), catalog_svc.f_unaccent(p.name)) DESC,
                         p.is_auction_enabled DESC,
                         p.created_at DESC,
                         p.id ASC
                LIMIT :limit
                """;
        Query nativeQuery = entityManager.createNativeQuery(sql, ProductJpaEntity.class);
        bind(nativeQuery, parameters);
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
