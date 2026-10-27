package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.CategoryBriefResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListData;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductPublicCategoryRow;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SearchServiceImpl implements SearchService {

    private static final Set<String> SUPPORTED_SORTS = Set.of(
            "newest", "relevance", "popular", "price_asc", "price_desc"
    );

    private final ProductJpaRepository productRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductImageJpaRepository imageRepository;

    @Override
    @Transactional(readOnly = true)
    public ProductListEnvelope searchProducts(SearchProductQuery query) {
        validateQuery(query);

        PageRequest pageRequest = PageRequest.of(query.page() - 1, query.limit());
        Page<ProductJpaEntity> productPage = productRepository.searchPublicProducts(
                query,
                CategoryHierarchyPolicy.maxDepth(),
                pageRequest
        );

        long total = productPage.getTotalElements();
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / query.limit());
        if (productPage.isEmpty()) {
            return ProductListEnvelope.of(new ProductListData(
                    List.of(),
                    new PaginationResponse(query.page(), query.limit(), total, totalPages)
            ));
        }

        List<ProductJpaEntity> products = productPage.getContent();
        List<UUID> productIds = products.stream().map(ProductJpaEntity::getId).toList();
        Map<UUID, CategoryBriefResponse> categoryByProductId = productRepository
                .findPublicCategoriesForProducts(productIds, CategoryHierarchyPolicy.maxDepth())
                .stream()
                .collect(Collectors.toMap(
                        ProductPublicCategoryRow::productId,
                        category -> new CategoryBriefResponse(category.categoryId(), category.categoryName())
                ));
        Map<UUID, List<ProductVariantJpaEntity>> variantsByProductId = variantRepository
                .findByProductIdInAndDeletedAtIsNull(productIds).stream()
                .filter(variant -> "ACTIVE".equalsIgnoreCase(variant.getStatus()))
                .collect(Collectors.groupingBy(ProductVariantJpaEntity::getProductId));
        Map<UUID, List<ProductImageJpaEntity>> imagesByProductId = imageRepository
                .findByProductIdInOrderBySortOrderAscIdAsc(productIds).stream()
                .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        List<ProductCardResponse> items = products.stream()
                .map(product -> toProductCard(
                        product,
                        categoryByProductId.get(product.getId()),
                        variantsByProductId.getOrDefault(product.getId(), List.of()),
                        imagesByProductId.getOrDefault(product.getId(), List.of())
                ))
                .toList();

        return ProductListEnvelope.of(new ProductListData(
                items,
                new PaginationResponse(query.page(), query.limit(), total, totalPages)
        ));
    }

    private void validateQuery(SearchProductQuery query) {
        if (query.minPrice() != null && query.maxPrice() != null
                && query.minPrice().compareTo(query.maxPrice()) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice cannot be greater than maxPrice");
        }
        if (!SUPPORTED_SORTS.contains(query.sort().toLowerCase(Locale.ROOT))) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Unsupported sort option: " + query.sort());
        }
    }

    private ProductCardResponse toProductCard(
            ProductJpaEntity product,
            CategoryBriefResponse category,
            Collection<ProductVariantJpaEntity> activeVariants,
            List<ProductImageJpaEntity> images
    ) {
        int variantCount = activeVariants.size();
        UUID defaultVariantId = variantCount == 1
                ? activeVariants.iterator().next().getId()
                : null;
        String thumbnail = images.stream()
                .filter(ProductImageJpaEntity::isPrimary)
                .findFirst()
                .or(() -> images.stream().findFirst())
                .map(ProductImageJpaEntity::getImageUrl)
                .orElse(null);

        // Search price semantics are Catalog displayPrice/VND only. Variant
        // values remain product configuration metadata and never influence
        // public Search filters, sorting, or the displayed Search price.
        BigDecimal displayPrice = product.getDisplayPrice();
        return new ProductCardResponse(
                product.getId(),
                product.getName(),
                product.getDescription(),
                displayPrice,
                product.getCurrency(),
                product.getCondition(),
                product.getStatus(),
                product.isAuctionEnabled(),
                thumbnail,
                category,
                product.getSellerId(),
                variantCount,
                defaultVariantId,
                null,
                null,
                null,
                null,
                null
        );
    }
}
