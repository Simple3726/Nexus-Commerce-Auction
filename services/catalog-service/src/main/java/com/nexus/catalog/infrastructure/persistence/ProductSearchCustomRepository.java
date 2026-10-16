package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Set;
import java.util.UUID;

public interface ProductSearchCustomRepository {

    Page<ProductJpaEntity> searchProducts(SearchProductQuery query, Set<UUID> scopedCategoryIds, Pageable pageable);
}
