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
        int pageNumber = query.page();
        int pageSize = query.limit();
        String sortParam = query.sort();

        Sort sortOrder = resolveSort(sortParam);
        PageRequest pageRequest = PageRequest.of(pageNumber - 1, pageSize, sortOrder);

        Specification<ProductJpaEntity> spec = ProductSearchSpecification.build(query);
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

    private Sort resolveSort(String sortParam) {
        if (sortParam == null || sortParam.isBlank() || "newest".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        if ("relevance".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        if ("price_asc".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.asc("displayPrice"), Sort.Order.desc("createdAt"));
        }
        if ("price_desc".equalsIgnoreCase(sortParam)) {
            return Sort.by(Sort.Order.desc("displayPrice"), Sort.Order.desc("createdAt"));
        }
        throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Unsupported sort option: " + sortParam);
    }
}
