package com.nexus.catalog.infrastructure.persistence.specification;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public class ProductSearchSpecification {

    public static Specification<ProductJpaEntity> build(SearchProductQuery query) {
        return build(query, null);
    }

    public static Specification<ProductJpaEntity> build(SearchProductQuery query, Set<UUID> scopedCategoryIds) {
        return (root, criteriaQuery, cb) -> {
            criteriaQuery.distinct(true);
            List<Predicate> predicates = new ArrayList<>();

            // 1. Mandatory filters: Product must be ACTIVE and not soft-deleted
            predicates.add(cb.equal(root.get("status"), ProductStatus.ACTIVE));
            predicates.add(cb.isNull(root.get("deletedAt")));

            // 2. Category must be ACTIVE and not soft-deleted
            Subquery<UUID> catSubquery = criteriaQuery.subquery(UUID.class);
            Root<CategoryJpaEntity> catRoot = catSubquery.from(CategoryJpaEntity.class);
            catSubquery.select(catRoot.get("id"))
                    .where(
                            cb.equal(catRoot.get("status"), "ACTIVE"),
                            cb.isNull(catRoot.get("deletedAt"))
                    );
            predicates.add(root.get("categoryId").in(catSubquery));

            // 3. Keyword full-text / trigram pattern search on name and description
            if (query.q() != null && !query.q().isBlank()) {
                String pattern = "%" + query.q().toLowerCase().trim() + "%";
                Predicate nameMatch = cb.like(cb.lower(root.get("name")), pattern);
                Predicate descMatch = cb.like(cb.lower(root.get("description")), pattern);
                predicates.add(cb.or(nameMatch, descMatch));
            }

            // 4. Category filter (with parent + descendant expansion if scopedCategoryIds provided)
            if (scopedCategoryIds != null && !scopedCategoryIds.isEmpty()) {
                predicates.add(root.get("categoryId").in(scopedCategoryIds));
            } else if (query.categoryId() != null) {
                predicates.add(cb.equal(root.get("categoryId"), query.categoryId()));
            }

            // 5. Min price filter
            if (query.minPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("displayPrice"), query.minPrice()));
            }

            // 6. Max price filter
            if (query.maxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("displayPrice"), query.maxPrice()));
            }

            // 7. Condition filter (NEW, LIKE_NEW, USED)
            if (query.condition() != null) {
                predicates.add(cb.equal(root.get("condition"), query.condition()));
            }

            // 8. Auction filter (true: auction only, false: buy-now only, null: all)
            if (query.isAuction() != null) {
                predicates.add(cb.equal(root.get("isAuctionEnabled"), query.isAuction()));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
