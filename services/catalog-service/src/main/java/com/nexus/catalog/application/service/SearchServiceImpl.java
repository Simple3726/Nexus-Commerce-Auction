package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.*;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.catalog.infrastructure.persistence.specification.ProductSearchSpecification;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SearchServiceImpl implements SearchService {

    private final ProductJpaRepository productRepository;
    private final CategoryJpaRepository categoryRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductImageJpaRepository imageRepository;

    @Override
    @Transactional(readOnly = true)
    public ProductListEnvelope searchProducts(SearchProductQuery query) {
        // SRCH-08 / T-09: Validate price bounds (minPrice <= maxPrice)
        if (query.minPrice() != null && query.maxPrice() != null && query.minPrice().compareTo(query.maxPrice()) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice cannot be greater than maxPrice");
        }

        int pageNumber = query.page();
        int pageSize = query.limit();
        String sortParam = query.sort();

        Sort sortOrder = resolveSort(sortParam);
        PageRequest pageRequest = PageRequest.of(pageNumber - 1, pageSize, sortOrder);

        // SRCH-04 / SRCH-05 / M-01 / M-03: Category scope and descendant expansion
        Set<UUID> targetCategoryIds = null;
        if (query.categoryId() != null) {
            Optional<CategoryJpaEntity> selectedCatOpt = categoryRepository.findByIdAndDeletedAtIsNull(query.categoryId());
            if (selectedCatOpt.isEmpty() || !"ACTIVE".equalsIgnoreCase(selectedCatOpt.get().getStatus())) {
                // Selected INACTIVE or missing category returns valid empty result
                return ProductListEnvelope.of(new ProductListData(
                        Collections.emptyList(),
                        new PaginationResponse(pageNumber, pageSize, 0, 0)
                ));
            }
            targetCategoryIds = resolveActiveCategoryHierarchy(selectedCatOpt.get().getId());
        }

        Specification<ProductJpaEntity> spec = ProductSearchSpecification.build(query, targetCategoryIds);
        Page<ProductJpaEntity> productPage = productRepository.findAll(spec, pageRequest);

        long total = productPage.getTotalElements();
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / pageSize);

        if (productPage.isEmpty()) {
            return ProductListEnvelope.of(new ProductListData(
                    Collections.emptyList(),
                    new PaginationResponse(pageNumber, pageSize, total, totalPages)
            ));
        }

        List<ProductJpaEntity> products = productPage.getContent();
        List<UUID> productIds = products.stream().map(ProductJpaEntity::getId).toList();
        Set<UUID> categoryIds = products.stream().map(ProductJpaEntity::getCategoryId).collect(Collectors.toSet());

        Map<UUID, CategoryJpaEntity> categoryMap = categoryRepository.findAllById(categoryIds).stream()
                .collect(Collectors.toMap(CategoryJpaEntity::getId, c -> c));

        Map<UUID, List<ProductVariantJpaEntity>> variantMap = variantRepository
                .findByProductIdInAndDeletedAtIsNull(productIds).stream()
                .collect(Collectors.groupingBy(ProductVariantJpaEntity::getProductId));

        Map<UUID, List<ProductImageJpaEntity>> imageMap = imageRepository
                .findByProductIdInOrderBySortOrderAscIdAsc(productIds).stream()
                .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        List<ProductCardResponse> items = new ArrayList<>();

        for (ProductJpaEntity p : products) {
            CategoryJpaEntity cat = categoryMap.get(p.getCategoryId());
            CategoryBriefResponse categoryBrief = cat != null
                    ? new CategoryBriefResponse(cat.getId(), cat.getName())
                    : new CategoryBriefResponse(p.getCategoryId(), "Unknown");

            List<ProductVariantJpaEntity> variants = variantMap.getOrDefault(p.getId(), Collections.emptyList())
                    .stream()
                    .filter(v -> "ACTIVE".equalsIgnoreCase(v.getStatus()))
                    .toList();

            int variantCount = variants.size();
            UUID defaultVariantId = variantCount == 1 ? variants.get(0).getId() : null;

            BigDecimal minPrice = variants.isEmpty()
                    ? p.getDisplayPrice()
                    : variants.stream()
                            .map(ProductVariantJpaEntity::getPrice)
                            .min(BigDecimal::compareTo)
                            .orElse(p.getDisplayPrice());

            List<ProductImageJpaEntity> images = imageMap.getOrDefault(p.getId(), Collections.emptyList());
            String thumbnail = null;
            if (!images.isEmpty()) {
                thumbnail = images.stream()
                        .filter(ProductImageJpaEntity::isPrimary)
                        .findFirst()
                        .map(ProductImageJpaEntity::getImageUrl)
                        .orElse(images.get(0).getImageUrl());
            }

            items.add(new ProductCardResponse(
                    p.getId(),
                    p.getName(),
                    p.getDescription(),
                    minPrice,
                    p.getCurrency(),
                    p.getCondition(),
                    p.getStatus(),
                    p.isAuctionEnabled(),
                    thumbnail,
                    categoryBrief,
                    p.getSellerId(),
                    variantCount,
                    defaultVariantId,
                    null,
                    null,
                    null,
                    null,
                    null
            ));
        }

        return ProductListEnvelope.of(new ProductListData(
                items,
                new PaginationResponse(pageNumber, pageSize, total, totalPages)
        ));
    }

    private Set<UUID> resolveActiveCategoryHierarchy(UUID rootId) {
        Set<UUID> result = new LinkedHashSet<>();
        result.add(rootId);

        List<CategoryJpaEntity> children = categoryRepository.findByParentIdAndStatusAndDeletedAtIsNull(rootId, "ACTIVE");
        if (!children.isEmpty()) {
            List<UUID> childIds = children.stream().map(CategoryJpaEntity::getId).toList();
            result.addAll(childIds);

            List<CategoryJpaEntity> grandchildren = categoryRepository.findByParentIdInAndStatusAndDeletedAtIsNull(childIds, "ACTIVE");
            grandchildren.forEach(gc -> result.add(gc.getId()));
        }
        return result;
    }

    private Sort resolveSort(String sortParam) {
        if (sortParam == null || sortParam.isBlank() || "newest".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        if ("relevance".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        // SRCH-10 / T-15: Discovery rule unreadiness
        if ("popular".equalsIgnoreCase(sortParam)) {
            throw new BusinessException(CatalogErrorCode.DISCOVERY_RULE_NOT_READY, "sort=popular is not ready yet");
        }
        // SRCH-09 / T-12: Deterministic stable sorting tie-break with id
        if ("price_asc".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.asc("displayPrice"), Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        if ("price_desc".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("displayPrice"), Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Unsupported sort option: " + sortParam);
    }
}
