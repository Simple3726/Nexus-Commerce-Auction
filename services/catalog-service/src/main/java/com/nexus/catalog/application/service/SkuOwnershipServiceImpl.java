package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.ProductCategorySnapshotResponse;
import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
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
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class SkuOwnershipServiceImpl implements SkuOwnershipService {

    private final ProductJpaRepository productRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductHideStateJpaRepository hideStateRepository;
    private final ProductImageJpaRepository imageRepository;
    private final CategoryJpaRepository categoryRepository;
    private final SellerStoreDirectoryService sellerStoreDirectoryService;

    public SkuOwnershipServiceImpl(
            ProductJpaRepository productRepository,
            ProductVariantJpaRepository variantRepository,
            ProductHideStateJpaRepository hideStateRepository,
            ProductImageJpaRepository imageRepository
    ) {
        this(productRepository, variantRepository, hideStateRepository, imageRepository, null, null);
    }

    @Autowired
    public SkuOwnershipServiceImpl(
            ProductJpaRepository productRepository,
            ProductVariantJpaRepository variantRepository,
            ProductHideStateJpaRepository hideStateRepository,
            ProductImageJpaRepository imageRepository,
            @Autowired(required = false) CategoryJpaRepository categoryRepository,
            @Autowired(required = false) SellerStoreDirectoryService sellerStoreDirectoryService
    ) {
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.hideStateRepository = hideStateRepository;
        this.imageRepository = imageRepository;
        this.categoryRepository = categoryRepository;
        this.sellerStoreDirectoryService = sellerStoreDirectoryService;
    }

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

        // Lấy ảnh đại diện chính và toàn bộ danh sách ảnh sản phẩm theo thứ tự
        List<ProductImageJpaEntity> productImages = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(product.getId());
        String imageUrl = resolvePrimaryImageUrl(productImages);
        List<String> imageUrls = resolveOrderedImageUrls(productImages);

        String categoryName = resolveCategoryName(product.getCategoryId());
        String productCondition = product.getCondition() != null ? product.getCondition().name() : null;

        String sellerName = null;
        String sellerAvatarUrl = null;
        UUID sellerStoreId = null;
        if (sellerStoreDirectoryService != null && product.getSellerId() != null) {
            try {
                SellerStoreDirectoryService.SellerStoreProfile profile =
                        sellerStoreDirectoryService.getSellerStore(product.getSellerId());
                if (profile != null) {
                    if (profile.store() != null) {
                        sellerStoreId = profile.store().id();
                        sellerName = trimToNull(profile.store().name());
                    }
                    if (profile.seller() != null) {
                        if (sellerName == null) {
                            sellerName = trimToNull(profile.seller().name());
                        }
                        sellerAvatarUrl = trimToNull(profile.seller().avatar());
                    }
                }
            } catch (Exception ex) {
                log.warn("Best-effort seller snapshot lookup failed for sellerId={}: {}",
                        product.getSellerId(), ex.getMessage());
            }
        }

        return SkuOwnershipResponse.builder()
                .productId(product.getId())
                .variantId(variant.getId())
                .sku(variant.getSku())
                .sellerId(product.getSellerId())
                .productName(product.getName())
                .productDescription(product.getDescription())
                .productCondition(productCondition)
                .categoryName(categoryName)
                .variantName(variant.getVariantName())
                .imageUrl(imageUrl)
                .imageUrls(imageUrls.isEmpty() ? null : imageUrls)
                .sellerName(sellerName)
                .sellerAvatarUrl(sellerAvatarUrl)
                .sellerStoreId(sellerStoreId)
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

        Map<UUID, String> categoryNamesById = resolveCategoryNamesBatch(productsById.values());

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

            List<ProductImageJpaEntity> productImages = imagesByProductId.get(product.getId());
            String imageUrl = resolvePrimaryImageUrl(productImages);
            List<String> imageUrls = resolveOrderedImageUrls(productImages);
            String categoryName = product.getCategoryId() != null ? categoryNamesById.get(product.getCategoryId()) : null;
            String productCondition = product.getCondition() != null ? product.getCondition().name() : null;

            results.add(SkuOwnershipResponse.builder()
                    .productId(product.getId())
                    .variantId(variant.getId())
                    .sku(variant.getSku())
                    .sellerId(product.getSellerId())
                    .productName(product.getName())
                    .productDescription(product.getDescription())
                    .productCondition(productCondition)
                    .categoryName(categoryName)
                    .variantName(variant.getVariantName())
                    .imageUrl(imageUrl)
                    .imageUrls(imageUrls.isEmpty() ? null : imageUrls)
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

    private String resolveCategoryName(UUID categoryId) {
        if (categoryId == null || categoryRepository == null) {
            return null;
        }
        return categoryRepository.findById(categoryId)
                .map(CategoryJpaEntity::getName)
                .map(SkuOwnershipServiceImpl::trimToNull)
                .orElse(null);
    }

    private Map<UUID, String> resolveCategoryNamesBatch(Collection<ProductJpaEntity> products) {
        if (categoryRepository == null || products == null || products.isEmpty()) {
            return Map.of();
        }
        Set<UUID> categoryIds = products.stream()
                .map(ProductJpaEntity::getCategoryId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (categoryIds.isEmpty()) {
            return Map.of();
        }
        List<CategoryJpaEntity> categories = categoryRepository.findAllById(categoryIds);
        if (categories == null || categories.isEmpty()) {
            return Map.of();
        }
        return categories.stream()
                .filter(Objects::nonNull)
                .filter(c -> trimToNull(c.getName()) != null)
                .collect(Collectors.toMap(CategoryJpaEntity::getId, c -> c.getName().trim(), (a, b) -> a));
    }

    private String resolvePrimaryImageUrl(List<ProductImageJpaEntity> images) {
        if (images == null || images.isEmpty()) {
            return null;
        }
        return images.stream()
                .filter(ProductImageJpaEntity::isPrimary)
                .map(ProductImageJpaEntity::getImageUrl)
                .filter(url -> trimToNull(url) != null)
                .findFirst()
                .orElseGet(() -> images.stream()
                        .map(ProductImageJpaEntity::getImageUrl)
                        .filter(url -> trimToNull(url) != null)
                        .findFirst()
                        .orElse(null));
    }

    private List<String> resolveOrderedImageUrls(List<ProductImageJpaEntity> images) {
        if (images == null || images.isEmpty()) {
            return List.of();
        }
        Set<String> ordered = new LinkedHashSet<>();
        images.stream()
                .filter(ProductImageJpaEntity::isPrimary)
                .map(ProductImageJpaEntity::getImageUrl)
                .map(SkuOwnershipServiceImpl::trimToNull)
                .filter(Objects::nonNull)
                .forEach(ordered::add);
        images.stream()
                .map(ProductImageJpaEntity::getImageUrl)
                .map(SkuOwnershipServiceImpl::trimToNull)
                .filter(Objects::nonNull)
                .forEach(ordered::add);
        return List.copyOf(ordered);
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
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

