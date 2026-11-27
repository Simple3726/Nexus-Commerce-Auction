package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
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

        List<ProductCardResponse> items = toProductCardList(productPage.getContent());

        return ProductListEnvelope.of(new ProductListData(
                items,
                new PaginationResponse(query.page(), query.limit(), total, totalPages)
        ));
    }

    @Override
    @Transactional(readOnly = true)
    public AutocompleteResponse autocomplete(String query) {
        if (query == null || query.isBlank()) {
            return new AutocompleteResponse(List.of(), List.of());
        }
        String cleanQuery = java.text.Normalizer.normalize(query, java.text.Normalizer.Form.NFC)
                .trim()
                .replaceAll("\\s+", " ");
        if (cleanQuery.isEmpty()) {
            return new AutocompleteResponse(List.of(), List.of());
        }
        if (cleanQuery.length() > 200) {
            cleanQuery = cleanQuery.substring(0, 200).trim();
            if (cleanQuery.isEmpty()) {
                return new AutocompleteResponse(List.of(), List.of());
            }
        }
        List<String> keywords = productRepository.findSuggestedKeywords(cleanQuery, 5);
        List<ProductJpaEntity> products = productRepository.findAutocompleteProducts(cleanQuery, 4);

        if (products.isEmpty()) {
            return new AutocompleteResponse(keywords, List.of());
        }

        List<UUID> productIds = products.stream().map(ProductJpaEntity::getId).toList();
        Map<UUID, List<ProductImageJpaEntity>> imagesByProductId = imageRepository
                .findByProductIdInOrderBySortOrderAscIdAsc(productIds).stream()
                .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        List<AutocompleteResponse.AutocompleteProductResponse> productItems = products.stream()
                .map(p -> {
                    List<ProductImageJpaEntity> images = imagesByProductId.getOrDefault(p.getId(), List.of());
                    String thumbnail = images.stream()
                            .filter(ProductImageJpaEntity::isPrimary)
                            .findFirst()
                            .or(() -> images.stream().findFirst())
                            .map(ProductImageJpaEntity::getImageUrl)
                            .orElse(null);
                    return new AutocompleteResponse.AutocompleteProductResponse(
                            p.getId(),
                            p.getName(),
                            thumbnail,
                            p.getDisplayPrice(),
                            p.getCurrency(),
                            p.isAuctionEnabled()
                    );
                })
                .toList();

        return new AutocompleteResponse(keywords, productItems);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductCardResponse> getSimilarProducts(UUID productId, int limit) {
        if (productId == null) {
            return List.of();
        }
        int effectiveLimit = (limit <= 0 || limit > 50) ? 6 : limit;
        List<ProductJpaEntity> products = productRepository.findSimilarProducts(productId, effectiveLimit);
        return toProductCardList(products);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductCardResponse> getCompatibleProducts(UUID productId, int limit) {
        if (productId == null) {
            return List.of();
        }
        int effectiveLimit = (limit <= 0 || limit > 50) ? 6 : limit;
        List<ProductJpaEntity> products = productRepository.findCompatibleProducts(productId, effectiveLimit);
        return toProductCardList(products);
    }

    private List<ProductCardResponse> toProductCardList(List<ProductJpaEntity> products) {
        if (products.isEmpty()) {
            return List.of();
        }
        List<UUID> productIds = products.stream().map(ProductJpaEntity::getId).toList();
        Map<UUID, CategoryBriefResponse> categoryByProductId = productRepository
                .findPublicCategoriesForProducts(productIds, CategoryHierarchyPolicy.maxDepth())
                .stream()
                .collect(Collectors.toMap(
                        ProductPublicCategoryRow::productId,
                        category -> new CategoryBriefResponse(
                                category.categoryId(),
                                category.categoryName(),
                                category.categorySlug()
                        )
                ));
        Map<UUID, List<ProductVariantJpaEntity>> variantsByProductId = variantRepository
                .findByProductIdInAndDeletedAtIsNull(productIds).stream()
                .filter(variant -> "ACTIVE".equalsIgnoreCase(variant.getStatus()))
                .collect(Collectors.groupingBy(ProductVariantJpaEntity::getProductId));
        Map<UUID, List<ProductImageJpaEntity>> imagesByProductId = imageRepository
                .findByProductIdInOrderBySortOrderAscIdAsc(productIds).stream()
                .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        return products.stream()
                .map(product -> toProductCard(
                        product,
                        categoryByProductId.get(product.getId()),
                        variantsByProductId.getOrDefault(product.getId(), List.of()),
                        imagesByProductId.getOrDefault(product.getId(), List.of())
                ))
                .toList();
    }

    private void validateQuery(SearchProductQuery query) {
        if (query.minPrice() != null && query.minPrice().compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must be non-negative");
        }
        if (query.maxPrice() != null && query.maxPrice().compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "maxPrice must be non-negative");
        }
        if (query.minPrice() != null && query.maxPrice() != null
                && query.minPrice().compareTo(query.maxPrice()) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice cannot be greater than maxPrice");
        }
        if (query.q() != null && query.q().length() > 200) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "q must not exceed 200 characters");
        }
        if (query.brand() != null && query.brand().length() > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "brand must not exceed 100 characters");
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
        Integer totalStock = activeVariants.isEmpty()
                ? null
                : activeVariants.stream()
                        .mapToInt(v -> v.getStockQuantity() != null ? Math.max(0, v.getStockQuantity()) : 0)
                        .sum();
        Object availability = totalStock != null
                ? java.util.Map.of("total_stock", totalStock, "in_stock", totalStock > 0)
                : null;
        String thumbnail = images.stream()
                .filter(ProductImageJpaEntity::isPrimary)
                .findFirst()
                .or(() -> images.stream().findFirst())
                .map(ProductImageJpaEntity::getImageUrl)
                .orElse(null);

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
                availability
        );
    }
}
