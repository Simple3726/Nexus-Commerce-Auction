package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.ProductCategorySnapshotResponse;
import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductPublicCategoryRow;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SkuOwnershipServiceImpl implements SkuOwnershipService {

    private final ProductJpaRepository productRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductHideStateJpaRepository hideStateRepository;
    private final ProductImageJpaRepository imageRepository;

    @Override
    @Transactional(readOnly = true)
    public SkuOwnershipResponse verifyOwnership(String identifier, UUID sellerId) {
        if (identifier == null || identifier.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "SKU identifier cannot be blank");
        }
        Objects.requireNonNull(sellerId, "sellerId is required");

        ProductVariantJpaEntity variant = resolveVariant(identifier.trim());
        ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(variant.getProductId())
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND, "Không tìm thấy sản phẩm của SKU"));

        // Anti-IDOR: Xác minh Seller sở hữu Product
        if (!product.getSellerId().equals(sellerId)) {
            log.warn("Seller ownership verification failed: product.sellerId={}, request.sellerId={}, productId={}",
                    product.getSellerId(), sellerId, product.getId());
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS, "Seller does not own this product/SKU");
        }

        // Kiểm tra điều kiện đủ để tham gia đấu giá (eligibility)
        boolean isHidden = hideStateRepository.existsByProductIdAndHiddenTrue(product.getId());
        boolean productActive = (product.getStatus() == ProductStatus.ACTIVE) && !isHidden;
        boolean variantActive = "ACTIVE".equalsIgnoreCase(variant.getStatus());
        boolean hasStock = (variant.getStockQuantity() == null || variant.getStockQuantity() > 0);
        boolean eligible = productActive && variantActive && hasStock;

        String ineligibleReason = null;
        if (!eligible) {
            if (isHidden) {
                ineligibleReason = "Sản phẩm đang bị ẩn bởi ban quản trị (moderation)";
            } else if (product.getStatus() != ProductStatus.ACTIVE) {
                ineligibleReason = "Sản phẩm chưa ở trạng thái ACTIVE (hiện tại: " + product.getStatus() + ")";
            } else if (!variantActive) {
                ineligibleReason = "Biến thể SKU không ở trạng thái ACTIVE (hiện tại: " + variant.getStatus() + ")";
            } else if (!hasStock) {
                ineligibleReason = "Biến thể SKU đã hết hàng (stockQuantity = 0)";
            }
        }

        // Lấy ảnh đại diện chính (isPrimary = true hoặc ảnh đầu tiên)
        String imageUrl = resolvePrimaryImageUrl(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(product.getId()));

        return SkuOwnershipResponse.builder()
                .productId(product.getId())
                .variantId(variant.getId())
                .sku(variant.getSku())
                .sellerId(product.getSellerId())
                .productName(product.getName())
                .variantName(variant.getVariantName())
                .imageUrl(imageUrl)
                .status(product.getStatus().name())
                .variantStatus(variant.getStatus())
                .isAuctionEnabled(product.isAuctionEnabled())
                .stockQuantity(variant.getStockQuantity())
                .eligible(eligible)
                .ineligibleReason(ineligibleReason)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<SkuOwnershipResponse> getSkuSnapshotsBatch(Collection<UUID> skuIds) {
        if (skuIds == null || skuIds.isEmpty()) {
            return List.of();
        }

        List<UUID> distinctIds = skuIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .limit(100)
                .toList();
        if (distinctIds.isEmpty()) {
            return List.of();
        }

        Map<UUID, ProductVariantJpaEntity> variantByInputId = new LinkedHashMap<>();
        List<ProductVariantJpaEntity> directVariants = variantRepository.findAllById(distinctIds);
        if (directVariants != null) {
            for (ProductVariantJpaEntity variant : directVariants) {
                if (variant != null && variant.getDeletedAt() == null) {
                    variantByInputId.put(variant.getId(), variant);
                }
            }
        }

        List<UUID> missingIds = distinctIds.stream()
                .filter(id -> !variantByInputId.containsKey(id))
                .toList();
        if (!missingIds.isEmpty()) {
            List<ProductVariantJpaEntity> legacyVariants = variantRepository.findByProductIdInAndDeletedAtIsNull(missingIds);
            if (legacyVariants != null && !legacyVariants.isEmpty()) {
                Map<UUID, List<ProductVariantJpaEntity>> variantsByProductId = legacyVariants.stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.groupingBy(ProductVariantJpaEntity::getProductId));
                for (UUID missingId : missingIds) {
                    List<ProductVariantJpaEntity> candidates = variantsByProductId.get(missingId);
                    if (candidates != null && candidates.size() == 1) {
                        variantByInputId.put(missingId, candidates.get(0));
                    }
                }
            }
        }

        if (variantByInputId.isEmpty()) {
            return List.of();
        }

        List<UUID> productIds = variantByInputId.values().stream()
                .map(ProductVariantJpaEntity::getProductId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (productIds.isEmpty()) {
            return List.of();
        }

        Map<UUID, ProductJpaEntity> productsById = productRepository.findAllById(productIds).stream()
                .filter(p -> p != null && p.getDeletedAt() == null)
                .collect(Collectors.toMap(ProductJpaEntity::getId, Function.identity(), (a, b) -> a));
        if (productsById.isEmpty()) {
            return List.of();
        }

        List<UUID> activeProductIds = new ArrayList<>(productsById.keySet());
        List<ProductImageJpaEntity> allImages = imageRepository.findByProductIdInOrderBySortOrderAscIdAsc(activeProductIds);
        Map<UUID, List<ProductImageJpaEntity>> imagesByProductId = allImages == null
                ? Map.of()
                : allImages.stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        List<SkuOwnershipResponse> results = new ArrayList<>();
        for (UUID inputId : distinctIds) {
            ProductVariantJpaEntity variant = variantByInputId.get(inputId);
            if (variant == null) {
                continue;
            }
            ProductJpaEntity product = productsById.get(variant.getProductId());
            if (product == null) {
                continue;
            }

            String imageUrl = resolvePrimaryImageUrl(imagesByProductId.get(product.getId()));
            results.add(SkuOwnershipResponse.builder()
                    .productId(product.getId())
                    .variantId(variant.getId())
                    .sku(variant.getSku())
                    .sellerId(product.getSellerId())
                    .productName(product.getName())
                    .variantName(variant.getVariantName())
                    .imageUrl(imageUrl)
                    .status(product.getStatus() != null ? product.getStatus().name() : null)
                    .variantStatus(variant.getStatus())
                    .build());
        }

        return results;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductCategorySnapshotResponse> getProductCategoriesBatch(Collection<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return List.of();
        }
        List<UUID> distinctIds = productIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .limit(100)
                .toList();
        if (distinctIds.isEmpty()) {
            return List.of();
        }
        List<ProductPublicCategoryRow> rows = productRepository.findCanonicalCategoriesByProductIds(distinctIds);
        if (rows == null || rows.isEmpty()) {
            return List.of();
        }
        return rows.stream()
                .filter(row -> row != null && row.productId() != null && row.categoryId() != null)
                .map(row -> new ProductCategorySnapshotResponse(
                        row.productId(),
                        row.categoryId(),
                        row.categoryName()
                ))
                .toList();
    }

    private String resolvePrimaryImageUrl(List<ProductImageJpaEntity> images) {
        if (images == null || images.isEmpty()) {
            return null;
        }
        return images.stream()
                .filter(ProductImageJpaEntity::isPrimary)
                .map(ProductImageJpaEntity::getImageUrl)
                .findFirst()
                .orElseGet(() -> images.get(0).getImageUrl());
    }

    private ProductVariantJpaEntity resolveVariant(String identifier) {
        UUID parsedUuid = null;
        try {
            parsedUuid = UUID.fromString(identifier);
        } catch (IllegalArgumentException ignored) {
            // identifier không phải UUID, xử lý như SKU string
        }

        ProductVariantJpaEntity variant = null;
        if (parsedUuid != null) {
            variant = variantRepository.findByIdAndDeletedAtIsNull(parsedUuid).orElse(null);
        }

        if (variant == null) {
            variant = variantRepository.findBySkuAndDeletedAtIsNull(identifier)
                    .or(() -> variantRepository.findBySkuIgnoreCaseAndDeletedAtIsNull(identifier))
                    .orElse(null);
        }

        if (variant == null && parsedUuid != null) {
            var productOpt = productRepository.findByIdAndDeletedAtIsNull(parsedUuid);
            if (productOpt.isPresent()) {
                List<ProductVariantJpaEntity> variants = variantRepository.findByProductIdAndDeletedAtIsNull(parsedUuid);
                if (variants.isEmpty()) {
                    throw new BusinessException(CatalogErrorCode.VARIANT_NOT_FOUND,
                            "Sản phẩm (" + parsedUuid + ") không có biến thể SKU hợp lệ");
                } else if (variants.size() > 1) {
                    throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                            "Product has multiple variants; specify variantId or skuCode instead of productId");
                } else {
                    variant = variants.get(0);
                }
            }
        }

        if (variant == null) {
            throw new BusinessException(CatalogErrorCode.VARIANT_NOT_FOUND, "Không tìm thấy biến thể SKU: " + identifier);
        }

        return variant;
    }

    @Override
    @Transactional
    public void updateSkuStock(UUID skuId, int stockQuantity) {
        if (skuId == null) {
            return;
        }
        variantRepository.findById(skuId).ifPresent(variant -> {
            int newStock = Math.max(0, stockQuantity);
            variant.setStockQuantity(newStock);
            variantRepository.save(variant);
            log.info("Updated catalog stock_quantity for SKU [{}] to {}", skuId, newStock);
        });
    }

    @Override
    @Transactional
    public void adjustSkuStock(UUID skuId, int delta) {
        if (skuId == null) {
            return;
        }
        variantRepository.findById(skuId).ifPresent(variant -> {
            int current = variant.getStockQuantity() != null ? variant.getStockQuantity() : 0;
            int updated = Math.max(0, current + delta);
            variant.setStockQuantity(updated);
            variantRepository.save(variant);
            log.info("Adjusted catalog stock_quantity for SKU [{}] by {} to {}", skuId, delta, updated);
        });
    }
}

