package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductStatusRequest;
import com.nexus.catalog.application.dto.response.*;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ProductServiceImpl implements ProductService {

    private final ProductJpaRepository productRepository;
    private final CategoryJpaRepository categoryRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductImageJpaRepository imageRepository;

    @Override
    public ProductListEnvelope getProductCards(Integer page, Integer limit, String sort) {
        int pageNumber = page != null ? page : 1;
        int pageSize = limit != null ? limit : 20;

        if (pageNumber < 1) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Page must be greater than or equal to 1");
        }
        if (pageSize < 1 || pageSize > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Limit must be between 1 and 100");
        }

        String sortParam = sort != null ? sort : "newest";
        if ("popular".equalsIgnoreCase(sortParam)) {
            throw new BusinessException(CatalogErrorCode.DISCOVERY_RULE_NOT_READY, "sort=popular is not ready yet");
        }
        if (!"newest".equalsIgnoreCase(sortParam)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Unsupported sort option: " + sortParam);
        }

        Sort sortOrder = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        PageRequest pageRequest = PageRequest.of(pageNumber - 1, pageSize, sortOrder);

        Page<ProductJpaEntity> productPage = productRepository.findActivePublicProducts(pageRequest);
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

            if (variants.isEmpty()) {
                log.error("Product {} is ACTIVE but has no ACTIVE variants", p.getId());
                throw new BusinessException(CatalogErrorCode.CATALOG_DATA_INVALID,
                        "Product " + p.getId() + " is ACTIVE but has no ACTIVE variants");
            }

            int variantCount = variants.size();
            UUID defaultVariantId = variantCount == 1 ? variants.get(0).getId() : null;

            BigDecimal minPrice = variants.stream()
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

    @Override
    @Transactional
    public ProductResponse createProduct(CreateProductRequest request) {
        log.info("Creating new product with name: {}, categoryId: {}", request.name(), request.categoryId());

        if (!categoryRepository.existsById(request.categoryId())) {
            log.warn("Category with ID {} not found", request.categoryId());
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
        }

        ProductJpaEntity entity = ProductJpaEntity.builder()
                .categoryId(request.categoryId())
                .sellerId(request.sellerId())
                .name(request.name())
                .description(request.description())
                .condition(request.condition())
                .displayPrice(request.displayPrice())
                .currency(request.currency() != null ? request.currency() : "VND")
                .isAuctionEnabled(Boolean.TRUE.equals(request.isAuctionEnabled()))
                .status(ProductStatus.DRAFT)
                .build();

        ProductJpaEntity saved = productRepository.save(entity);
        log.info("Product created successfully with ID: {}", saved.getId());
        return ProductResponse.fromEntity(saved);
    }

    @Override
    public Page<ProductResponse> getProducts(Pageable pageable) {
        log.debug("Fetching products with pageable: {}", pageable);
        return productRepository.findByDeletedAtIsNull(pageable)
                .map(ProductResponse::fromEntity);
    }

    @Override
    public ProductResponse getProductById(UUID id) {
        log.debug("Fetching product with ID: {}", id);
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
        return ProductResponse.fromEntity(entity);
    }

    @Override
    @Transactional
    public ProductResponse updateProduct(UUID id, UpdateProductRequest request) {
        log.info("Updating product with ID: {}", id);
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        if (request.categoryId() != null && !categoryRepository.existsById(request.categoryId())) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
        }

        if (request.categoryId() != null) {
            entity.setCategoryId(request.categoryId());
        }
        entity.setName(request.name());
        if (request.description() != null) {
            entity.setDescription(request.description());
        }
        if (request.condition() != null) {
            entity.setCondition(request.condition());
        }
        if (request.displayPrice() != null) {
            entity.setDisplayPrice(request.displayPrice());
        }
        if (request.currency() != null) {
            entity.setCurrency(request.currency());
        }
        if (request.isAuctionEnabled() != null) {
            entity.setAuctionEnabled(request.isAuctionEnabled());
        }

        ProductJpaEntity updated = productRepository.save(entity);
        log.info("Product updated successfully with ID: {}", updated.getId());
        return ProductResponse.fromEntity(updated);
    }

    @Override
    @Transactional
    public ProductResponse updateProductStatus(UUID id, UpdateProductStatusRequest request) {
        log.info("Updating product status with ID: {} to {}", id, request.status());
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        entity.setStatus(request.status());
        ProductJpaEntity updated = productRepository.save(entity);
        return ProductResponse.fromEntity(updated);
    }

    @Override
    @Transactional
    public void deleteProduct(UUID id) {
        log.info("Soft deleting product with ID: {}", id);
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        entity.setDeletedAt(Instant.now());
        productRepository.save(entity);
        log.info("Product soft-deleted successfully with ID: {}", id);
    }
}
