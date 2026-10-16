package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.*;

@Repository
public class ProductSearchCustomRepositoryImpl implements ProductSearchCustomRepository {

    @PersistenceContext
    private EntityManager entityManager;

    @Override
    @SuppressWarnings("unchecked")
    public Page<ProductJpaEntity> searchProducts(SearchProductQuery query, Set<UUID> scopedCategoryIds, Pageable pageable) {
        StringBuilder whereClause = new StringBuilder(" WHERE p.status = 'ACTIVE' AND p.deleted_at IS NULL AND c.status = 'ACTIVE' AND c.deleted_at IS NULL ");
        Map<String, Object> params = new HashMap<>();

        // 1. Category scope filter (parent + active descendants)
        if (scopedCategoryIds != null && !scopedCategoryIds.isEmpty()) {
            whereClause.append(" AND p.category_id IN (:scopedCategoryIds) ");
            params.put("scopedCategoryIds", scopedCategoryIds);
        } else if (query.categoryId() != null) {
            whereClause.append(" AND p.category_id = :categoryId ");
            params.put("categoryId", query.categoryId());
        }

        // 2. Keyword with typo-tolerance and unaccent
        boolean hasKeyword = query.q() != null && !query.q().isBlank();
        if (hasKeyword) {
            String rawQ = query.q().trim();
            whereClause.append(" AND ( ")
                    .append("   catalog_svc.f_unaccent(p.name) ILIKE '%' || catalog_svc.f_unaccent(:qRaw) || '%' ")
                    .append("   OR extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:qRaw)) >= 0.25 ")
                    .append("   OR catalog_svc.f_unaccent(coalesce(p.description, '')) ILIKE '%' || catalog_svc.f_unaccent(:qRaw) || '%' ")
                    .append(" ) ");
            params.put("qRaw", rawQ);
        }

        // 3. Price filter with variant alignment
        if (query.minPrice() != null && query.maxPrice() != null) {
            whereClause.append(" AND ( ")
                    .append("   (p.display_price >= :minPrice AND p.display_price <= :maxPrice) ")
                    .append("   OR EXISTS ( ")
                    .append("     SELECT 1 FROM catalog_svc.product_variants v ")
                    .append("     WHERE v.product_id = p.id AND v.status = 'ACTIVE' AND v.deleted_at IS NULL ")
                    .append("       AND v.price >= :minPrice AND v.price <= :maxPrice ")
                    .append("   ) ")
                    .append(" ) ");
            params.put("minPrice", query.minPrice());
            params.put("maxPrice", query.maxPrice());
        } else if (query.minPrice() != null) {
            whereClause.append(" AND ( ")
                    .append("   p.display_price >= :minPrice ")
                    .append("   OR EXISTS ( ")
                    .append("     SELECT 1 FROM catalog_svc.product_variants v ")
                    .append("     WHERE v.product_id = p.id AND v.status = 'ACTIVE' AND v.deleted_at IS NULL ")
                    .append("       AND v.price >= :minPrice ")
                    .append("   ) ")
                    .append(" ) ");
            params.put("minPrice", query.minPrice());
        } else if (query.maxPrice() != null) {
            whereClause.append(" AND ( ")
                    .append("   p.display_price <= :maxPrice ")
                    .append("   OR EXISTS ( ")
                    .append("     SELECT 1 FROM catalog_svc.product_variants v ")
                    .append("     WHERE v.product_id = p.id AND v.status = 'ACTIVE' AND v.deleted_at IS NULL ")
                    .append("       AND v.price <= :maxPrice ")
                    .append("   ) ")
                    .append(" ) ");
            params.put("maxPrice", query.maxPrice());
        }

        // 4. Condition filter
        if (query.condition() != null) {
            whereClause.append(" AND p.condition = :condition ");
            params.put("condition", query.condition().name());
        }

        // 5. Auction filter
        if (query.isAuction() != null) {
            whereClause.append(" AND p.is_auction_enabled = :isAuction ");
            params.put("isAuction", query.isAuction());
        }

        // Count query
        String countSql = "SELECT COUNT(p.id) FROM catalog_svc.products p JOIN catalog_svc.categories c ON p.category_id = c.id " + whereClause;
        Query countQuery = entityManager.createNativeQuery(countSql);
        params.forEach(countQuery::setParameter);
        long total = ((Number) countQuery.getSingleResult()).longValue();

        if (total == 0) {
            return new PageImpl<>(Collections.emptyList(), pageable, 0);
        }

        // Main data query
        StringBuilder selectSql = new StringBuilder("SELECT p.* FROM catalog_svc.products p JOIN catalog_svc.categories c ON p.category_id = c.id ");
        selectSql.append(whereClause);

        String sort = query.sort();
        if ("relevance".equalsIgnoreCase(sort) && hasKeyword) {
            selectSql.append(" ORDER BY ( ")
                    .append("   extensions.similarity(catalog_svc.f_unaccent(p.name), catalog_svc.f_unaccent(:qRaw)) * 3.0 + ")
                    .append("   extensions.similarity(catalog_svc.f_unaccent(coalesce(p.description, '')), catalog_svc.f_unaccent(:qRaw)) * 1.0 ")
                    .append(" ) DESC, p.created_at DESC, p.id ASC ");
        } else if ("popular".equalsIgnoreCase(sort)) {
            selectSql.append(" ORDER BY p.is_auction_enabled DESC, p.created_at DESC, p.id ASC ");
        } else if ("price_asc".equalsIgnoreCase(sort)) {
            selectSql.append(" ORDER BY p.display_price ASC, p.created_at DESC, p.id ASC ");
        } else if ("price_desc".equalsIgnoreCase(sort)) {
            selectSql.append(" ORDER BY p.display_price DESC, p.created_at DESC, p.id ASC ");
        } else {
            selectSql.append(" ORDER BY p.created_at DESC, p.id ASC ");
        }

        Query dataQuery = entityManager.createNativeQuery(selectSql.toString(), ProductJpaEntity.class);
        params.forEach(dataQuery::setParameter);
        dataQuery.setFirstResult((int) pageable.getOffset());
        dataQuery.setMaxResults(pageable.getPageSize());

        List<ProductJpaEntity> items = dataQuery.getResultList();
        return new PageImpl<>(items, pageable, total);
    }
}
