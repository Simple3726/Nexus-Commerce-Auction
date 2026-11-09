package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ProductSearchCustomRepository {

    Page<ProductJpaEntity> searchPublicProducts(
            SearchProductQuery query,
            int maxDepth,
            Pageable pageable
    );

    List<ProductPublicCategoryRow> findPublicCategoriesForProducts(
            Collection<UUID> productIds,
            int maxDepth
    );

    List<String> findSuggestedKeywords(String query, int limit);

    List<ProductJpaEntity> findAutocompleteProducts(String query, int limit);

    List<ProductJpaEntity> findSimilarProducts(UUID productId, int limit);

    List<ProductJpaEntity> findCompatibleProducts(UUID productId, int limit);
}
