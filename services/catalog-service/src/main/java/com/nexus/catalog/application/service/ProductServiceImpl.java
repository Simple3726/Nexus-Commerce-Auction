package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.CreateProductVariantRequest;
import com.nexus.catalog.application.dto.request.ProductImageRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductVariantRequest;
import com.nexus.catalog.application.dto.response.*;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.application.port.AuctionReferencePort;
import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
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
@Slf4j
@Transactional(readOnly = true)
public class ProductServiceImpl implements ProductService {

    private final ProductJpaRepository productRepository;
    private final CategoryJpaRepository categoryRepository;
    private final ProductCategoryMembershipJpaRepository membershipRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;
    private final ProductVariantJpaRepository variantRepository;
    private final ProductImageJpaRepository imageRepository;
    private final VariantAttributeValueJpaRepository variantAttributeRepository;
    private final CategoryAttributeJpaRepository categoryAttributeRepository;
    private final com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher;
    private final ProductVariantManager variantManager;
    private final SellerStoreDirectoryService sellerStoreDirectoryService;
    private final AuctionReferencePort auctionReferencePort;

    public ProductServiceImpl(
            ProductJpaRepository productRepository,
            CategoryJpaRepository categoryRepository,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            ProductVariantJpaRepository variantRepository,
            ProductImageJpaRepository imageRepository,
            com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher
    ) {
        this(
                productRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                variantRepository,
                imageRepository,
                null,
                null,
                outboxPublisher,
                null,
                null
        );
    }

    public ProductServiceImpl(
            ProductJpaRepository productRepository,
            CategoryJpaRepository categoryRepository,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            ProductVariantJpaRepository variantRepository,
            ProductImageJpaRepository imageRepository,
            com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher,
            SellerStoreDirectoryService sellerStoreDirectoryService
    ) {
        this(
                productRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                variantRepository,
                imageRepository,
                null,
                null,
                outboxPublisher,
                sellerStoreDirectoryService,
                null
        );
    }

    public ProductServiceImpl(
            ProductJpaRepository productRepository,
            CategoryJpaRepository categoryRepository,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            ProductVariantJpaRepository variantRepository,
            ProductImageJpaRepository imageRepository,
            VariantAttributeValueJpaRepository variantAttributeRepository,
            CategoryAttributeJpaRepository categoryAttributeRepository,
            com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher
    ) {
        this(
                productRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                variantRepository,
                imageRepository,
                variantAttributeRepository,
                categoryAttributeRepository,
                outboxPublisher,
                null,
                null
        );
    }

    public ProductServiceImpl(
            ProductJpaRepository productRepository,
            CategoryJpaRepository categoryRepository,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            ProductVariantJpaRepository variantRepository,
            ProductImageJpaRepository imageRepository,
            VariantAttributeValueJpaRepository variantAttributeRepository,
            CategoryAttributeJpaRepository categoryAttributeRepository,
            com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher,
            SellerStoreDirectoryService sellerStoreDirectoryService
    ) {
        this(
                productRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                variantRepository,
                imageRepository,
                variantAttributeRepository,
                categoryAttributeRepository,
                outboxPublisher,
                sellerStoreDirectoryService,
                null
        );
    }

    @Autowired
    public ProductServiceImpl(
            ProductJpaRepository productRepository,
            CategoryJpaRepository categoryRepository,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            ProductVariantJpaRepository variantRepository,
            ProductImageJpaRepository imageRepository,
            VariantAttributeValueJpaRepository variantAttributeRepository,
            CategoryAttributeJpaRepository categoryAttributeRepository,
            com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher,
            @Autowired(required = false) SellerStoreDirectoryService sellerStoreDirectoryService,
            @Autowired(required = false) AuctionReferencePort auctionReferencePort
    ) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.membershipRepository = membershipRepository;
        this.mappingRepository = mappingRepository;
        this.variantRepository = variantRepository;
        this.imageRepository = imageRepository;
        this.variantAttributeRepository = variantAttributeRepository;
        this.categoryAttributeRepository = categoryAttributeRepository;
        this.outboxPublisher = outboxPublisher;
        this.sellerStoreDirectoryService = sellerStoreDirectoryService;
        this.auctionReferencePort = auctionReferencePort;
        this.variantManager = new ProductVariantManager(
                variantRepository,
                variantAttributeRepository,
                categoryAttributeRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                outboxPublisher
        );
    }

    @Override
    public ProductListEnvelope getProductCards(Integer page, Integer limit, String sort) {
        int pageNumber = page != null ? page : 1;
        int pageSize = limit != null ? limit : 20;

        validatePagination(pageNumber, pageSize, sort);

        // The native public-product query owns its stable SQL ordering
        // (created_at DESC, id ASC). Pageable supplies only offset and limit.
        PageRequest pageRequest = PageRequest.of(pageNumber - 1, pageSize);

        Page<ProductJpaEntity> productPage = productRepository.findActivePublicProducts(
                CategoryHierarchyPolicy.maxDepth(), pageRequest);
        return buildProductListEnvelope(productPage, pageNumber, pageSize);
    }

    @Override
    public ProductListEnvelope getSellerProductCards(UUID sellerId, String status, Integer page, Integer limit, String sort) {
        if (sellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "sellerId is required");
        }
        int pageNumber = page != null ? page : 1;
        int pageSize = limit != null ? limit : 20;

        validatePagination(pageNumber, pageSize, sort);

        PageRequest pageRequest = PageRequest.of(pageNumber - 1, pageSize,
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.ASC, "id")));

        Page<ProductJpaEntity> productPage;
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status.trim())) {
            productPage = productRepository.findBySellerIdAndDeletedAtIsNull(sellerId, pageRequest);
        } else {
            ProductStatus productStatus;
            try {
                productStatus = ProductStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                        "Invalid status filter. Allowed values: ALL, DRAFT, ACTIVE, INACTIVE");
            }
            productPage = productRepository.findBySellerIdAndStatusAndDeletedAtIsNull(sellerId, productStatus, pageRequest);
        }

        return buildProductListEnvelope(productPage, pageNumber, pageSize);
    }

    private void validatePagination(int pageNumber, int pageSize, String sort) {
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
    }

    private ProductListEnvelope buildProductListEnvelope(
            Page<ProductJpaEntity> productPage,
            int pageNumber,
            int pageSize
    ) {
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
        Map<UUID, CategoryBriefResponse> categoryByProductId = new HashMap<>();

        Set<UUID> directCategoryIds = products.stream()
                .map(ProductJpaEntity::getCategoryId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (!directCategoryIds.isEmpty()) {
            Map<UUID, CategoryJpaEntity> categoriesById = categoryRepository.findAllById(directCategoryIds).stream()
                    .collect(Collectors.toMap(CategoryJpaEntity::getId, c -> c));
            for (ProductJpaEntity p : products) {
                CategoryJpaEntity cat = p.getCategoryId() != null ? categoriesById.get(p.getCategoryId()) : null;
                if (cat != null) {
                    categoryByProductId.put(
                            p.getId(),
                            new CategoryBriefResponse(cat.getId(), cat.getName(), cat.getSlug())
                    );
                }
            }
        }

        List<UUID> missingProductIds = products.stream()
                .filter(p -> !categoryByProductId.containsKey(p.getId()))
                .map(ProductJpaEntity::getId)
                .toList();
        if (!missingProductIds.isEmpty()) {
            productRepository.findPublicCategoriesForProducts(missingProductIds, CategoryHierarchyPolicy.maxDepth())
                    .forEach(category -> categoryByProductId.putIfAbsent(
                            category.productId(),
                            new CategoryBriefResponse(
                                    category.categoryId(),
                                    category.categoryName(),
                                    category.categorySlug()
                            )
                    ));
        }

        Map<UUID, List<ProductVariantJpaEntity>> variantMap = variantRepository
                .findByProductIdInAndDeletedAtIsNull(productIds).stream()
                .collect(Collectors.groupingBy(ProductVariantJpaEntity::getProductId));

        Map<UUID, List<ProductImageJpaEntity>> imageMap = imageRepository
                .findByProductIdInOrderBySortOrderAscIdAsc(productIds).stream()
                .collect(Collectors.groupingBy(ProductImageJpaEntity::getProductId));

        List<ProductCardResponse> items = new ArrayList<>();

        for (ProductJpaEntity p : products) {
            CategoryBriefResponse categoryBrief = categoryByProductId.get(p.getId());

            List<ProductVariantJpaEntity> variants = variantMap.getOrDefault(p.getId(), Collections.emptyList())
                    .stream()
                    .filter(v -> "ACTIVE".equalsIgnoreCase(v.getStatus()))
                    .toList();

            int variantCount = variants.size();
            UUID defaultVariantId = variantCount == 1 ? variants.get(0).getId() : null;
            Integer totalStock = variants.isEmpty()
                    ? null
                    : variants.stream()
                            .mapToInt(v -> v.getStockQuantity() != null ? Math.max(0, v.getStockQuantity()) : 0)
                            .sum();
            Object availability = totalStock != null
                    ? java.util.Map.of("total_stock", totalStock, "in_stock", totalStock > 0)
                    : null;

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
                    availability
            ));
        }

        return ProductListEnvelope.of(new ProductListData(
                items,
                new PaginationResponse(pageNumber, pageSize, total, totalPages)
        ));
    }

    @Override
    @Transactional
    public ProductResponse createProduct(UUID actorId, UUID targetSellerId, CreateProductRequest request) {
        UUID authenticatedActorId = requireAuthenticatedActor(actorId);
        UUID verifiedTargetSellerId = requireTargetSeller(targetSellerId);
        log.info("Creating new product with name: {}, categoryId: {}, targetSellerId: {}, actorId: {}",
                request.name(), request.categoryId(), verifiedTargetSellerId, authenticatedActorId);

        String currency = requireVndCurrency(request.currency() == null
                ? ProductCurrencyPolicy.defaultCurrency()
                : request.currency());
        BigDecimal displayPrice = resolveCreateDisplayPrice(request.displayPrice(), request.variants());
        Set<UUID> categoryIds = resolveCreateCategoryIds(request);
        categoryIds.forEach(categoryId ->
                validateNewStoreMembershipForProduct(categoryId, verifiedTargetSellerId, ProductStatus.DRAFT));

        ProductJpaEntity entity = ProductJpaEntity.builder()
                .categoryId(request.categoryId())
                .sellerId(verifiedTargetSellerId)
                .createdBy(authenticatedActorId)
                .name(request.name())
                .description(request.description())
                .condition(request.condition())
                .displayPrice(displayPrice)
                .currency(currency)
                .isAuctionEnabled(Boolean.TRUE.equals(request.isAuctionEnabled()))
                .status(ProductStatus.DRAFT)
                .build();

        ProductJpaEntity saved = productRepository.save(entity);
        membershipRepository.saveAll(categoryIds.stream()
                .map(categoryId -> ProductCategoryMembershipJpaEntity.current(saved.getId(), categoryId, authenticatedActorId))
                .toList());

        List<ProductImageJpaEntity> savedImages = saveProductImages(saved.getId(), request.images());
        List<ProductVariantResponse> savedVariants = variantManager.createVariants(saved, request.variants());
        log.info("Product created successfully with ID: {}, images: {}, variants: {}",
                saved.getId(), savedImages.size(), savedVariants.size());

        outboxPublisher.publish("catalog.product_created.v1", saved.getId(), saved);

        return ProductResponse.fromEntity(
                saved,
                orderedCategoryIds(saved, categoryIds),
                savedImages.stream().map(ProductImageResponse::fromEntity).toList(),
                request.variants() == null ? null : savedVariants
        );
    }

    @Override
    @Transactional
    public ProductVariantResponse addVariant(
            UUID productId,
            UUID actorId,
            boolean isAdmin,
            CreateProductVariantRequest request
    ) {
        UUID authenticatedActorId = requireAuthenticatedActor(actorId);
        if (request == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant payload is required");
        }
        ProductJpaEntity product = requireOwnedProduct(productId, authenticatedActorId, isAdmin);
        List<ProductVariantResponse> created = variantManager.createVariants(product, List.of(request));
        return created.get(0);
    }

    @Override
    public List<ProductVariantResponse> getVariantsByProductId(
            UUID productId,
            String status,
            UUID actorId,
            boolean isAdmin
    ) {
        ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
        boolean isOwnerOrAdmin = isAdmin || (actorId != null && product.getSellerId().equals(actorId));
        if (!isOwnerOrAdmin && product.getStatus() != ProductStatus.ACTIVE) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }

        Set<String> statuses = resolveVariantStatusFilter(status, isOwnerOrAdmin, actorId != null);
        return variantManager.listVariants(productId, statuses);
    }

    @Override
    @Transactional
    public ProductVariantResponse updateVariant(
            UUID productId,
            UUID variantId,
            UUID actorId,
            boolean isAdmin,
            UpdateProductVariantRequest request
    ) {
        UUID authenticatedActorId = requireAuthenticatedActor(actorId);
        if (request == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant update payload is required");
        }
        ProductJpaEntity product = requireOwnedProduct(productId, authenticatedActorId, isAdmin);
        ProductVariantJpaEntity variant = variantManager.requireVariant(productId, variantId);
        return variantManager.updateVariant(product, variant, request);
    }

    @Override
    @Transactional
    public void deleteVariant(
            UUID productId,
            UUID variantId,
            UUID actorId,
            boolean isAdmin
    ) {
        UUID authenticatedActorId = requireAuthenticatedActor(actorId);
        ProductJpaEntity product = requireOwnedProduct(productId, authenticatedActorId, isAdmin);
        ProductVariantJpaEntity variant = variantManager.requireVariant(productId, variantId);
        if (auctionReferencePort != null) {
            AuctionReferencePort.AuctionReferenceStatus ref = auctionReferencePort.checkSkuReferences(variantId);
            if (ref != null && ref.hasAnyAuction()) {
                throw new BusinessException(CatalogErrorCode.VARIANT_LINKED_TO_AUCTION,
                        "Cannot delete variant SKU because it is referenced by " + ref.totalAuctionCount() + " auction(s)");
            }
        }
        variantManager.softDeleteVariant(product, variant);
    }

    private ProductJpaEntity requireOwnedProduct(UUID productId, UUID authenticatedActorId, boolean isAdmin) {
        ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
        if (!isAdmin && !product.getSellerId().equals(authenticatedActorId)) {
            log.warn("User {} unauthorized to modify variants of product {} owned by seller {}",
                    authenticatedActorId, productId, product.getSellerId());
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }
        return product;
    }

    private Set<String> resolveVariantStatusFilter(String status, boolean isOwnerOrAdmin, boolean isAuthenticated) {
        if (status == null || status.isBlank()) {
            return isOwnerOrAdmin ? null : Set.of(ProductVariantManager.STATUS_ACTIVE);
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "ALL" -> {
                if (!isOwnerOrAdmin) {
                    throw new BusinessException(isAuthenticated
                            ? CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS
                            : CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
                }
                yield null;
            }
            case ProductVariantManager.STATUS_ACTIVE -> Set.of(ProductVariantManager.STATUS_ACTIVE);
            case ProductVariantManager.STATUS_INACTIVE -> {
                if (!isOwnerOrAdmin) {
                    throw new BusinessException(isAuthenticated
                            ? CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS
                            : CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
                }
                yield Set.of(ProductVariantManager.STATUS_INACTIVE);
            }
            default -> throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Invalid status filter. Allowed values: ALL, ACTIVE, INACTIVE");
        };
    }

    private BigDecimal resolveCreateDisplayPrice(BigDecimal displayPrice, List<CreateProductVariantRequest> variants) {
        if (displayPrice != null) {
            if (displayPrice.signum() < 0) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Price must be non-negative");
            }
            return displayPrice;
        }
        if (variants == null || variants.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Display price is required when no variants are provided");
        }
        Optional<BigDecimal> minActivePrice = variants.stream()
                .filter(Objects::nonNull)
                .filter(v -> v.status() == null
                        || v.status().isBlank()
                        || ProductVariantManager.STATUS_ACTIVE.equalsIgnoreCase(v.status().trim()))
                .map(CreateProductVariantRequest::price)
                .filter(Objects::nonNull)
                .min(BigDecimal::compareTo);
        Optional<BigDecimal> minAnyPrice = minActivePrice.isPresent()
                ? minActivePrice
                : variants.stream()
                        .filter(Objects::nonNull)
                        .map(CreateProductVariantRequest::price)
                        .filter(Objects::nonNull)
                        .min(BigDecimal::compareTo);
        BigDecimal resolved = minAnyPrice.orElseThrow(() -> new BusinessException(
                CatalogErrorCode.INVALID_REQUEST, "Variant price is required"));
        if (resolved.signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Variant price must be non-negative");
        }
        return resolved;
    }

    @Override
    public Page<ProductResponse> getProducts(Pageable pageable) {
        log.debug("Fetching products with pageable: {}", pageable);
        Page<ProductJpaEntity> products = productRepository.findByDeletedAtIsNull(pageable);
        Map<UUID, List<UUID>> categoryIdsByProduct = categoryIdsByProduct(products.getContent());
        return products.map(product -> ProductResponse.fromEntity(
                product,
                orderedCategoryIds(product, categoryIdsByProduct.getOrDefault(product.getId(), List.of()))
        ));
    }

    @Override
    public PublicProductDetailResponse getProductById(UUID id) {
        return getProductById(id, null, false);
    }

    @Override
    public PublicProductDetailResponse getProductById(UUID id, UUID currentUserId, boolean isAdmin) {
        log.debug("Fetching product with ID: {}, user: {}, isAdmin: {}", id, currentUserId, isAdmin);
        Optional<ProductJpaEntity> publicEntity = productRepository.findActivePublicById(id, CategoryHierarchyPolicy.maxDepth());
        ProductJpaEntity entity;
        if (publicEntity.isPresent()) {
            entity = publicEntity.get();
        } else if (currentUserId != null || isAdmin) {
            ProductJpaEntity found = productRepository.findByIdAndDeletedAtIsNull(id)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
            if (isAdmin || found.getSellerId().equals(currentUserId)) {
                entity = found;
            } else {
                throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
            }
        } else {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }

        List<ProductImageJpaEntity> images = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(id);
        CategoryBriefResponse categoryBrief = productRepository
                .findPublicCategoriesForProducts(List.of(entity.getId()), CategoryHierarchyPolicy.maxDepth())
                .stream()
                .findFirst()
                .map(c -> new CategoryBriefResponse(c.categoryId(), c.categoryName(), c.categorySlug()))
                .orElse(null);
        if (categoryBrief == null && entity.getCategoryId() != null) {
            categoryBrief = categoryRepository.findById(entity.getCategoryId())
                    .map(c -> new CategoryBriefResponse(c.getId(), c.getName(), c.getSlug()))
                    .orElse(null);
        }
        return PublicProductDetailResponse.fromEntity(
                entity,
                images.stream().map(ProductImageResponse::fromEntity).toList(),
                categoryBrief
        );
    }

    @Override
    public ProductSellerResponse getProductSellerInfo(UUID productId) {
        return getProductSellerInfo(productId, null, false);
    }

    @Override
    public ProductSellerResponse getProductSellerInfo(UUID productId, UUID currentUserId, boolean isAdmin) {
        log.debug("Fetching product seller info with ID: {}, user: {}, isAdmin: {}", productId, currentUserId, isAdmin);
        if (productId == null) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }

        Optional<ProductJpaEntity> publicEntity = productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth());
        ProductJpaEntity entity;
        if (publicEntity.isPresent()) {
            entity = publicEntity.get();
        } else if (currentUserId != null || isAdmin) {
            ProductJpaEntity found = productRepository.findByIdAndDeletedAtIsNull(productId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
            if (isAdmin || (found.getSellerId() != null && found.getSellerId().equals(currentUserId))) {
                entity = found;
            } else {
                throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
            }
        } else {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }

        UUID sellerId = entity.getSellerId();
        if (sellerId == null) {
            throw new BusinessException(CatalogErrorCode.STORE_NOT_FOUND, "Product does not have an associated seller");
        }

        if (sellerStoreDirectoryService == null) {
            throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE, "Seller store directory service is not configured");
        }

        SellerStoreDirectoryService.SellerStoreProfile profile = sellerStoreDirectoryService.getSellerStore(sellerId);
        if (profile == null || profile.seller() == null || profile.store() == null) {
            throw new BusinessException(CatalogErrorCode.STORE_NOT_FOUND, "Store not found for seller");
        }

        long totalProducts = productRepository.countActivePublicProductsBySellerId(sellerId);

        return new ProductSellerResponse(
                new ProductSellerResponse.SellerSummary(
                        profile.seller().id(),
                        profile.seller().name(),
                        profile.seller().avatar()
                ),
                new ProductSellerResponse.StoreSummary(
                        profile.store().id(),
                        profile.store().name(),
                        totalProducts,
                        new ProductSellerResponse.RatingSummary(
                                profile.store().averageRating(),
                                profile.store().totalReviews()
                        ),
                        null,
                        null
                )
        );
    }

    @Override
    @Transactional
    public ProductResponse updateProduct(UUID id, UUID currentUserId, boolean isAdmin, UpdateProductRequest request) {
        UUID authenticatedActorId = requireAuthenticatedActor(currentUserId);
        log.info("Updating product with ID: {}, requestedBy: {}, isAdmin: {}", id, authenticatedActorId, isAdmin);
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        if (!isAdmin && !entity.getSellerId().equals(authenticatedActorId)) {
            log.warn("User {} unauthorized to update product {} owned by seller {}", authenticatedActorId, id, entity.getSellerId());
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }

        String currency = requireVndCurrency(request.currency() == null
                ? entity.getCurrency()
                : request.currency());
        ProductStatus targetStatus = request.status() != null ? request.status() : entity.getStatus();
        Set<UUID> updatedMembershipCategoryIds = updateMemberships(entity, authenticatedActorId, request, targetStatus);
        if (request.status() == ProductStatus.ACTIVE && entity.getStatus() != ProductStatus.ACTIVE) {
            validatePublishableStoreCategoryMappings(entity, updatedMembershipCategoryIds);
        }
        if (request.name() != null) {
            entity.setName(request.name());
        }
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
            entity.setCurrency(currency);
        }
        if (request.isAuctionEnabled() != null) {
            entity.setAuctionEnabled(request.isAuctionEnabled());
        }

        boolean statusChanged = false;
        ProductStatus oldStatus = entity.getStatus();
        if (request.status() != null && request.status() != oldStatus) {
            entity.setStatus(request.status());
            statusChanged = true;
        }

        ProductJpaEntity updated = productRepository.save(entity);
        log.info("Product updated successfully with ID: {}", updated.getId());

        if (request.images() != null) {
            imageRepository.deleteByProductId(updated.getId());
            imageRepository.flush();
            saveProductImages(updated.getId(), request.images());
        }

        if (statusChanged) {
            outboxPublisher.publish("catalog.product_status_changed.v1", updated.getId(), Map.of(
                    "productId", updated.getId(),
                    "sellerId", updated.getSellerId(),
                    "oldStatus", oldStatus,
                    "newStatus", updated.getStatus()
            ));
        }
        outboxPublisher.publish("catalog.product_updated.v1", updated.getId(), updated);

        List<ProductImageJpaEntity> currentImages = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(updated.getId());
        return ProductResponse.fromEntity(
                updated,
                categoryIdsForProduct(updated),
                currentImages.stream().map(ProductImageResponse::fromEntity).toList()
        );
    }

    @Override
    @Transactional
    public void deleteProduct(UUID id, UUID currentUserId, boolean isAdmin) {
        UUID authenticatedActorId = requireAuthenticatedActor(currentUserId);
        log.info("Soft deleting product with ID: {}, requestedBy: {}, isAdmin: {}", id, authenticatedActorId, isAdmin);
        ProductJpaEntity entity = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        if (!isAdmin && !entity.getSellerId().equals(authenticatedActorId)) {
            log.warn("User {} unauthorized to delete product {} owned by seller {}", authenticatedActorId, id, entity.getSellerId());
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }

        if (auctionReferencePort != null) {
            AuctionReferencePort.AuctionReferenceStatus ref = auctionReferencePort.checkProductReferences(id);
            if (ref != null && ref.hasAnyAuction()) {
                throw new BusinessException(CatalogErrorCode.PRODUCT_LINKED_TO_AUCTION,
                        "Cannot delete product because it is referenced by " + ref.totalAuctionCount() + " auction(s)");
            }
        }

        entity.setDeletedAt(Instant.now());
        productRepository.save(entity);
        log.info("Product soft-deleted successfully with ID: {}", id);

        outboxPublisher.publish("catalog.product_deleted.v1", id, Map.of(
                "productId", id,
                "sellerId", entity.getSellerId(),
                "deletedAt", entity.getDeletedAt().toString()
        ));
    }

    private UUID requireAuthenticatedActor(UUID actorId) {
        if (actorId == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
        }
        return actorId;
    }

    private String requireVndCurrency(String currency) {
        if (!ProductCurrencyPolicy.isSupported(currency)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "currency must be " + ProductCurrencyPolicy.VND);
        }
        return currency;
    }

    private UUID requireTargetSeller(UUID targetSellerId) {
        if (targetSellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "target seller is required");
        }
        return targetSellerId;
    }

    private Set<UUID> resolveCreateCategoryIds(CreateProductRequest request) {
        if (request.categoryId() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "categoryId is required");
        }
        List<UUID> requestedIds = request.categoryIds();
        if (requestedIds == null) {
            return Set.of(request.categoryId());
        }
        if (requestedIds.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "categoryIds must not be empty");
        }

        Set<UUID> categoryIds = uniqueCategoryIds(requestedIds, "categoryIds");
        if (!categoryIds.contains(request.categoryId())) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "categoryIds must contain the legacy categoryId anchor");
        }
        return categoryIds;
    }

    private Set<UUID> updateMemberships(
            ProductJpaEntity product,
            UUID currentUserId,
            UpdateProductRequest request,
            ProductStatus targetProductStatus
    ) {
        boolean hasLegacyCategoryChange = request.categoryId() != null;
        boolean hasMembershipCommands = request.addCategoryIds() != null || request.removeCategoryIds() != null;

        if (hasLegacyCategoryChange && hasMembershipCommands) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "categoryId cannot be changed together with membership commands");
        }
        if (!hasLegacyCategoryChange && !hasMembershipCommands) {
            return null;
        }

        List<ProductCategoryMembershipJpaEntity> memberships = membershipRepository.findByIdProductId(product.getId());
        if (memberships.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "Product has no current category membership");
        }

        if (hasLegacyCategoryChange) {
            return replaceSingleLegacyMembership(product, currentUserId, request.categoryId(), memberships, targetProductStatus);
        }

        return applyMembershipCommands(product, currentUserId, request, memberships, targetProductStatus);
    }

    private Set<UUID> replaceSingleLegacyMembership(
            ProductJpaEntity product,
            UUID currentUserId,
            UUID categoryId,
            List<ProductCategoryMembershipJpaEntity> memberships,
            ProductStatus targetProductStatus
    ) {
        if (memberships.size() != 1) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "Legacy categoryId PATCH is not allowed when a product has multiple memberships");
        }

        ProductCategoryMembershipJpaEntity currentMembership = memberships.get(0);
        UUID currentCategoryId = currentMembership.getId().getCategoryId();
        if (currentCategoryId.equals(categoryId)) {
            return Set.of(currentCategoryId);
        }

        validateNewStoreMembershipForProduct(categoryId, product.getSellerId(), targetProductStatus);
        membershipRepository.delete(currentMembership);
        membershipRepository.save(ProductCategoryMembershipJpaEntity.current(product.getId(), categoryId, currentUserId));
        product.setCategoryId(categoryId);
        return Set.of(categoryId);
    }

    private Set<UUID> applyMembershipCommands(
            ProductJpaEntity product,
            UUID currentUserId,
            UpdateProductRequest request,
            List<ProductCategoryMembershipJpaEntity> memberships,
            ProductStatus targetProductStatus
    ) {
        Set<UUID> addCategoryIds = uniqueCategoryIds(orEmpty(request.addCategoryIds()), "addCategoryIds");
        Set<UUID> removeCategoryIds = uniqueCategoryIds(orEmpty(request.removeCategoryIds()), "removeCategoryIds");

        Set<UUID> overlappingIds = new HashSet<>(addCategoryIds);
        overlappingIds.retainAll(removeCategoryIds);
        if (!overlappingIds.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "A category cannot be added and removed in the same request");
        }
        if (removeCategoryIds.contains(product.getCategoryId())) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "The legacy categoryId anchor cannot be removed without an approved reassignment flow");
        }

        Set<UUID> currentCategoryIds = memberships.stream()
                .map(membership -> membership.getId().getCategoryId())
                .collect(Collectors.toSet());
        Set<UUID> resultingCategoryIds = new HashSet<>(currentCategoryIds);
        resultingCategoryIds.removeAll(removeCategoryIds);
        resultingCategoryIds.addAll(addCategoryIds);
        if (resultingCategoryIds.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "A product must retain at least one current category membership");
        }

        addCategoryIds.stream()
                .filter(categoryId -> !currentCategoryIds.contains(categoryId))
                .forEach(categoryId ->
                        validateNewStoreMembershipForProduct(categoryId, product.getSellerId(), targetProductStatus));

        List<ProductCategoryMembershipJpaEntity> membershipsToRemove = memberships.stream()
                .filter(membership -> removeCategoryIds.contains(membership.getId().getCategoryId()))
                .toList();
        List<ProductCategoryMembershipJpaEntity> membershipsToAdd = addCategoryIds.stream()
                .filter(categoryId -> !currentCategoryIds.contains(categoryId))
                .map(categoryId -> ProductCategoryMembershipJpaEntity.current(product.getId(), categoryId, currentUserId))
                .toList();
        membershipRepository.deleteAll(membershipsToRemove);
        membershipRepository.saveAll(membershipsToAdd);
        if (!membershipsToRemove.isEmpty() || !membershipsToAdd.isEmpty()) {
            // Membership-only PATCH operations must participate in @Version optimistic locking.
            product.setUpdatedAt(Instant.now());
        }
        return resultingCategoryIds;
    }

    private Set<UUID> uniqueCategoryIds(List<UUID> categoryIds, String fieldName) {
        if (categoryIds.stream().anyMatch(Objects::isNull)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, fieldName + " cannot contain null values");
        }
        Set<UUID> uniqueIds = new LinkedHashSet<>(categoryIds);
        if (uniqueIds.size() != categoryIds.size()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, fieldName + " cannot contain duplicate values");
        }
        return uniqueIds;
    }

    private List<UUID> orEmpty(List<UUID> categoryIds) {
        return categoryIds == null ? List.of() : categoryIds;
    }

    /**
     * Validates a newly requested Product membership. Existing memberships are
     * deliberately not revalidated by ordinary Product PATCH operations: a
     * later mapping review or GLOBAL hide must not rewrite legacy data as a
     * side effect of editing unrelated Product fields.
     */
    private void validateNewStoreMembershipForProduct(
            UUID storeCategoryId,
            UUID productSellerId,
            ProductStatus targetProductStatus
    ) {
        if (productSellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Product sellerId is required");
        }

        validateCategoryLineageForNewMembership(
                storeCategoryId, CategoryScope.STORE, productSellerId);

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findById(storeCategoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                        "STORE category must have an approved GLOBAL mapping"));
        boolean pendingAllowedForDraft = targetProductStatus == ProductStatus.DRAFT
                && mapping.getStatus() == StoreCategoryGlobalMappingStatus.PENDING;
        if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.APPROVED && !pendingAllowedForDraft) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "STORE category mapping must be APPROVED before Product membership can be added");
        }

        validateCategoryLineageForNewMembership(
                mapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null);
    }

    private void validatePublishableStoreCategoryMappings(ProductJpaEntity product, Set<UUID> resolvedCategoryIds) {
        Collection<UUID> categoryIds = resolvedCategoryIds != null
                ? resolvedCategoryIds
                : membershipRepository.findByIdProductId(product.getId()).stream()
                        .map(membership -> membership.getId().getCategoryId())
                        .toList();
        if (categoryIds.isEmpty()) {
            return;
        }
        List<StoreCategoryGlobalMappingJpaEntity> mappings = categoryIds.stream()
                .map(mappingRepository::findById)
                .flatMap(Optional::stream)
                .toList();
        if (mappings.isEmpty()) {
            return;
        }
        boolean hasApprovedMapping = mappings.stream()
                .anyMatch(mapping -> mapping.getStatus() == StoreCategoryGlobalMappingStatus.APPROVED);
        if (!hasApprovedMapping) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                    "STORE category mapping must be APPROVED before publishing product as ACTIVE");
        }
    }

    private void validateCategoryLineageForNewMembership(
            UUID categoryId,
            CategoryScope expectedScope,
            UUID expectedSellerId
    ) {
        UUID currentCategoryId = categoryId;
        Set<UUID> visitedCategoryIds = new HashSet<>();
        boolean directCategory = true;
        int traversalDepth = 0;

        while (currentCategoryId != null) {
            if (++traversalDepth > CategoryHierarchyPolicy.maxDepth()) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy exceeds the supported depth");
            }
            if (!visitedCategoryIds.add(currentCategoryId)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains a cycle");
            }

            boolean isDirectCategory = directCategory;
            CategoryJpaEntity category = categoryRepository.findByIdForShare(currentCategoryId)
                    .orElseThrow(() -> new BusinessException(
                            isDirectCategory ? CatalogErrorCode.CATEGORY_NOT_FOUND : CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                            isDirectCategory ? "Category not found" : "Category hierarchy contains a missing ancestor"
                    ));
            if (category.getDeletedAt() != null || !"ACTIVE".equalsIgnoreCase(category.getStatus())) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_INACTIVE);
            }
            if (category.getScope() == null) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_SCOPE_UNCLASSIFIED);
            }
            if (category.getScope() != expectedScope) {
                if (isDirectCategory && expectedScope == CategoryScope.STORE
                        && category.getScope() == CategoryScope.GLOBAL) {
                    throw new BusinessException(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT,
                            "Products cannot be directly assigned to GLOBAL categories");
                }
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains a context mismatch");
            }
            if (expectedScope == CategoryScope.GLOBAL && category.getSellerId() != null) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "GLOBAL category cannot have a seller owner");
            }
            if (expectedScope == CategoryScope.STORE && !Objects.equals(expectedSellerId, category.getSellerId())) {
                throw new BusinessException(CatalogErrorCode.STORE_CATEGORY_OWNER_MISMATCH);
            }
            currentCategoryId = category.getParentId();
            directCategory = false;
        }
    }

    private List<UUID> categoryIdsForProduct(ProductJpaEntity product) {
        List<UUID> categoryIds = membershipRepository.findByIdProductId(product.getId()).stream()
                .map(membership -> membership.getId().getCategoryId())
                .toList();
        return orderedCategoryIds(product, categoryIds);
    }

    private Map<UUID, List<UUID>> categoryIdsByProduct(Collection<ProductJpaEntity> products) {
        if (products.isEmpty()) {
            return Map.of();
        }
        Set<UUID> productIds = products.stream().map(ProductJpaEntity::getId).collect(Collectors.toSet());
        return membershipRepository.findByIdProductIdIn(productIds).stream()
                .collect(Collectors.groupingBy(
                        membership -> membership.getId().getProductId(),
                        Collectors.mapping(membership -> membership.getId().getCategoryId(), Collectors.toList())
                ));
    }

    private List<UUID> orderedCategoryIds(ProductJpaEntity product, Collection<UUID> categoryIds) {
        List<UUID> ordered = new ArrayList<>(categoryIds);
        ordered.remove(product.getCategoryId());
        ordered.sort(Comparator.comparing(UUID::toString));
        ordered.add(0, product.getCategoryId());
        return ordered;
    }

    private List<ProductImageJpaEntity> saveProductImages(UUID productId, List<ProductImageRequest> imageRequests) {
        if (imageRequests == null || imageRequests.isEmpty()) {
            return Collections.emptyList();
        }

        long galleryImageCount = imageRequests.stream()
                .filter(img -> img != null && img.imageUrl() != null && !img.imageUrl().contains("#variant="))
                .count();
        if (galleryImageCount > 12 || imageRequests.size() > 62) {
            throw new BusinessException(CatalogErrorCode.MEDIA_TOO_MANY_FILES,
                    "A product may have at most 12 gallery images and 50 variant images");
        }

        boolean hasPrimary = imageRequests.stream().anyMatch(img -> Boolean.TRUE.equals(img.isPrimary()));
        List<ProductImageJpaEntity> entities = new ArrayList<>(imageRequests.size());
        boolean primaryAssigned = false;

        for (int i = 0; i < imageRequests.size(); i++) {
            ProductImageRequest req = imageRequests.get(i);
            if (req.imageUrl() == null || req.imageUrl().isBlank()) {
                continue;
            }
            boolean isPrimary;
            if (!hasPrimary) {
                isPrimary = (i == 0);
            } else if (Boolean.TRUE.equals(req.isPrimary()) && !primaryAssigned) {
                isPrimary = true;
                primaryAssigned = true;
            } else {
                isPrimary = false;
            }

            int sortOrder = req.sortOrder() != null ? req.sortOrder() : i;
            entities.add(ProductImageJpaEntity.builder()
                    .productId(productId)
                    .imageUrl(req.imageUrl().trim())
                    .isPrimary(isPrimary)
                    .sortOrder(sortOrder)
                    .build());
        }

        Set<Integer> usedOrders = new HashSet<>();
        for (int i = 0; i < entities.size(); i++) {
            ProductImageJpaEntity entity = entities.get(i);
            if (entity.getSortOrder() < 0 || !usedOrders.add(entity.getSortOrder())) {
                entity.setSortOrder(i);
            }
        }

        return imageRepository.saveAll(entities);
    }
}
