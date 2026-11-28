package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.CreateProductVariantRequest;
import com.nexus.catalog.application.dto.request.UpdateProductVariantRequest;
import com.nexus.catalog.application.dto.request.VariantAttributeRequest;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.ProductVariantResponse;
import com.nexus.catalog.application.port.AuctionReferencePort;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductVariantServiceTest {

    @Mock
    private ProductJpaRepository productRepository;
    @Mock
    private CategoryJpaRepository categoryRepository;
    @Mock
    private ProductCategoryMembershipJpaRepository membershipRepository;
    @Mock
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;
    @Mock
    private ProductVariantJpaRepository variantRepository;
    @Mock
    private ProductImageJpaRepository imageRepository;
    @Mock
    private VariantAttributeValueJpaRepository variantAttributeRepository;
    @Mock
    private CategoryAttributeJpaRepository categoryAttributeRepository;
    @Mock
    private CatalogOutboxPublisher outboxPublisher;
    @Mock
    private AuctionReferencePort auctionReferencePort;

    private ProductServiceImpl productService;

    private final UUID sellerId = UUID.randomUUID();
    private final UUID storeCategoryId = UUID.randomUUID();
    private final UUID globalCategoryId = UUID.randomUUID();
    private final UUID colorAttrId = UUID.fromString("a3333333-4444-5555-6666-777777777777");

    @BeforeEach
    void setUp() {
        productService = new ProductServiceImpl(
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
                auctionReferencePort
        );
        lenient().when(categoryRepository.findByIdForShare(any(UUID.class)))
                .thenAnswer(inv -> categoryRepository.findById(inv.getArgument(0)));
        lenient().when(variantRepository.save(any(ProductVariantJpaEntity.class))).thenAnswer(inv -> {
            ProductVariantJpaEntity v = inv.getArgument(0);
            if (v.getId() == null) {
                v.setId(UUID.randomUUID());
            }
            return v;
        });
        lenient().when(variantAttributeRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void createProduct_withVariants_savesVariantsAttributesComputesDisplayPriceAndPublishesOutbox() {
        stubApprovedCategoryAndColorAttribute();
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(inv -> {
            ProductJpaEntity p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        CreateProductVariantRequest v1 = new CreateProductVariantRequest(
                "NX-SONY-BLK-001", "Mau Den (Black)", new BigDecimal("7500000"), "ACTIVE", 20, null,
                List.of(new VariantAttributeRequest(colorAttrId, "Black"))
        );
        CreateProductVariantRequest v2 = new CreateProductVariantRequest(
                "NX-SONY-SLV-002", "Mau Bac (Silver)", new BigDecimal("7800000"), "ACTIVE", 15, null,
                List.of(new VariantAttributeRequest(colorAttrId, "Silver"))
        );

        CreateProductRequest request = new CreateProductRequest(
                storeCategoryId, sellerId, "Tai nghe Sony WH-1000XM5", "Desc",
                ProductCondition.NEW, null, "VND", false, null, null, List.of(v1, v2)
        );

        ProductResponse response = productService.createProduct(sellerId, sellerId, request);

        assertThat(response.displayPrice()).isEqualByComparingTo("7500000");
        assertThat(response.variants()).hasSize(2);
        assertThat(response.variants().get(0).sku()).isEqualTo("NX-SONY-BLK-001");
        assertThat(response.variants().get(0).initialStock()).isEqualTo(20);
        assertThat(response.variants().get(0).attributes())
                .extracting(a -> a.value())
                .containsExactly("Black");

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(outboxPublisher, times(2)).publish(
                eq(ProductVariantManager.AGGREGATE_TYPE),
                eq(ProductVariantManager.VARIANT_CREATED_EVENT),
                any(UUID.class),
                payloadCaptor.capture()
        );
        assertThat(payloadCaptor.getAllValues().get(0)).containsEntry("sku", "NX-SONY-BLK-001")
                .containsEntry("initialStock", 20);
        assertThat(payloadCaptor.getAllValues().get(1)).containsEntry("sku", "NX-SONY-SLV-002")
                .containsEntry("initialStock", 15);
    }

    @Test
    void createProduct_whenDuplicateSkuInPayload_throwsVariantSkuDuplicate() {
        stubApprovedCategoryAndColorAttribute();
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(inv -> {
            ProductJpaEntity p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        CreateProductVariantRequest v1 = new CreateProductVariantRequest(
                "NX-SONY-BLK-001", "Black 1", new BigDecimal("7500000"), "ACTIVE", 10, null, List.of()
        );
        CreateProductVariantRequest v2 = new CreateProductVariantRequest(
                "NX-SONY-BLK-001", "Black 2", new BigDecimal("7800000"), "ACTIVE", 10, null, List.of()
        );

        CreateProductRequest request = new CreateProductRequest(
                storeCategoryId, sellerId, "Sony", "Desc",
                ProductCondition.NEW, new BigDecimal("7500000"), "VND", false, null, null, List.of(v1, v2)
        );

        assertThatThrownBy(() -> productService.createProduct(sellerId, sellerId, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.VARIANT_SKU_DUPLICATE));
    }

    @Test
    void addVariant_whenOwnerSeller_createsVariantAndPublishesOutbox() {
        ProductJpaEntity product = sampleProduct();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        stubColorAttributeOnly();

        CreateProductVariantRequest request = new CreateProductVariantRequest(
                "NX-SONY-BLU-003", "Mau Xanh Midnight", new BigDecimal("8200000"), "ACTIVE", 10, null,
                List.of(new VariantAttributeRequest(colorAttrId, "Midnight Blue"))
        );

        ProductVariantResponse response = productService.addVariant(product.getId(), sellerId, false, request);

        assertThat(response.productId()).isEqualTo(product.getId());
        assertThat(response.sku()).isEqualTo("NX-SONY-BLU-003");
        assertThat(response.initialStock()).isEqualTo(10);
        verify(outboxPublisher).publish(
                eq(ProductVariantManager.AGGREGATE_TYPE),
                eq(ProductVariantManager.VARIANT_CREATED_EVENT),
                eq(response.id()),
                any()
        );
    }

    @Test
    void addVariant_whenSkuAlreadyExists_throwsVariantSkuDuplicate() {
        ProductJpaEntity product = sampleProduct();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(variantRepository.existsBySku("NX-SONY-BLK-001")).thenReturn(true);

        CreateProductVariantRequest request = new CreateProductVariantRequest(
                "NX-SONY-BLK-001", "Mau Den", new BigDecimal("7500000"), "ACTIVE", 5, null, List.of()
        );

        assertThatThrownBy(() -> productService.addVariant(product.getId(), sellerId, false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.VARIANT_SKU_DUPLICATE));
    }

    @Test
    void addVariant_whenAnotherSeller_throwsUnauthorizedAccess() {
        ProductJpaEntity product = sampleProduct();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        CreateProductVariantRequest request = new CreateProductVariantRequest(
                "NX-SONY-BLU-003", "Mau Xanh", new BigDecimal("8200000"), "ACTIVE", 10, null, List.of()
        );

        assertThatThrownBy(() -> productService.addVariant(product.getId(), UUID.randomUUID(), false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS));
    }

    @Test
    void addVariant_whenSelectValueIsNotAllowed_throwsAttributeValueInvalid() {
        ProductJpaEntity product = sampleProduct();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        stubColorAttributeOnly();

        CreateProductVariantRequest request = new CreateProductVariantRequest(
                "NX-SONY-PNK-004", "Mau Hong", new BigDecimal("8200000"), "ACTIVE", 10, null,
                List.of(new VariantAttributeRequest(colorAttrId, "NeonPink"))
        );

        assertThatThrownBy(() -> productService.addVariant(product.getId(), sellerId, false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.ATTRIBUTE_VALUE_INVALID));
    }

    @Test
    void addVariant_whenDuplicateAttributeCombinationExists_throwsVariantCombinationDuplicate() {
        ProductJpaEntity product = sampleProduct();
        UUID existingVariantId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        stubColorAttributeOnly();
        when(variantRepository.findByProductIdAndDeletedAtIsNull(product.getId())).thenReturn(List.of(
                ProductVariantJpaEntity.builder().id(existingVariantId).productId(product.getId()).sku("SKU-1").build()
        ));
        when(variantAttributeRepository.findByVariantIdIn(List.of(existingVariantId))).thenReturn(List.of(
                VariantAttributeValueJpaEntity.builder()
                        .variantId(existingVariantId)
                        .attributeId(colorAttrId)
                        .value("Black")
                        .build()
        ));

        CreateProductVariantRequest request = new CreateProductVariantRequest(
                "NX-SONY-BLK-DUP", "Mau Den 2", new BigDecimal("7600000"), "ACTIVE", 5, null,
                List.of(new VariantAttributeRequest(colorAttrId, "black"))
        );

        assertThatThrownBy(() -> productService.addVariant(product.getId(), sellerId, false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.VARIANT_COMBINATION_DUPLICATE));
    }

    @Test
    void updateAndDeleteVariant_ownerCanUpdateAndSoftDelete() {
        ProductJpaEntity product = sampleProduct();
        UUID variantId = UUID.randomUUID();
        ProductVariantJpaEntity variant = ProductVariantJpaEntity.builder()
                .id(variantId)
                .productId(product.getId())
                .sku("NX-SONY-BLK-001")
                .variantName("Mau Den")
                .price(new BigDecimal("7500000"))
                .status("ACTIVE")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(variantRepository.findByIdAndProductIdAndDeletedAtIsNull(variantId, product.getId()))
                .thenReturn(Optional.of(variant));

        ProductVariantResponse updated = productService.updateVariant(
                product.getId(), variantId, sellerId, false,
                new UpdateProductVariantRequest("Mau Den Nham", new BigDecimal("7600000"), 25, "INACTIVE", null)
        );

        assertThat(updated.variantName()).isEqualTo("Mau Den Nham");
        assertThat(updated.price()).isEqualByComparingTo("7600000");
        assertThat(updated.initialStock()).isEqualTo(25);
        assertThat(updated.status()).isEqualTo("INACTIVE");

        when(auctionReferencePort.checkSkuReferences(variantId))
                .thenReturn(new AuctionReferencePort.AuctionReferenceStatus(false, false, 0, 0));
        productService.deleteVariant(product.getId(), variantId, sellerId, false);
        assertThat(variant.getDeletedAt()).isNotNull();
    }

    @Test
    void deleteVariant_whenLinkedToAuction_throwsConflictAndDoesNotSoftDelete() {
        ProductJpaEntity product = sampleProduct();
        UUID variantId = UUID.randomUUID();
        ProductVariantJpaEntity variant = ProductVariantJpaEntity.builder()
                .id(variantId)
                .productId(product.getId())
                .sku("NX-AUC-LOCKED")
                .variantName("Auction Variant")
                .price(new BigDecimal("7500000"))
                .stockQuantity(1)
                .status("ACTIVE")
                .build();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(variantRepository.findByIdAndProductIdAndDeletedAtIsNull(variantId, product.getId()))
                .thenReturn(Optional.of(variant));
        when(auctionReferencePort.checkSkuReferences(variantId))
                .thenReturn(new AuctionReferencePort.AuctionReferenceStatus(true, true, 1, 1));

        assertThatThrownBy(() -> productService.deleteVariant(product.getId(), variantId, sellerId, false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.VARIANT_LINKED_TO_AUCTION));

        assertThat(variant.getDeletedAt()).isNull();
    }

    private ProductJpaEntity sampleProduct() {
        return ProductJpaEntity.builder()
                .id(UUID.randomUUID())
                .categoryId(storeCategoryId)
                .sellerId(sellerId)
                .name("Sony WH-1000XM5")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("7500000"))
                .currency("VND")
                .status(ProductStatus.ACTIVE)
                .build();
    }

    private void stubApprovedCategoryAndColorAttribute() {
        CategoryJpaEntity storeCategory = CategoryJpaEntity.builder()
                .id(storeCategoryId)
                .name("Headphones")
                .level(1)
                .status("ACTIVE")
                .scope(CategoryScope.STORE)
                .sellerId(sellerId)
                .build();
        CategoryJpaEntity globalCategory = CategoryJpaEntity.builder()
                .id(globalCategoryId)
                .name("Audio")
                .level(1)
                .status("ACTIVE")
                .scope(CategoryScope.GLOBAL)
                .build();
        when(categoryRepository.findById(storeCategoryId)).thenReturn(Optional.of(storeCategory));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(globalCategory));
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                StoreCategoryGlobalMappingJpaEntity.builder()
                        .storeCategoryId(storeCategoryId)
                        .globalCategoryId(globalCategoryId)
                        .status(StoreCategoryGlobalMappingStatus.APPROVED)
                        .build()
        ));
        stubColorAttributeOnly();
    }

    private void stubColorAttributeOnly() {
        CategoryAttributeJpaEntity colorAttr = CategoryAttributeJpaEntity.builder()
                .id(colorAttrId)
                .categoryId(storeCategoryId)
                .code("color")
                .name("Color")
                .scope(CategoryAttributeJpaEntity.SCOPE_VARIANT)
                .dataType(CategoryAttributeJpaEntity.TYPE_SELECT)
                .allowedValues("[\"Black\",\"Silver\",\"Midnight Blue\"]")
                .required(false)
                .build();
        lenient().when(categoryAttributeRepository.findByCategoryIdIn(any())).thenReturn(List.of(colorAttr));
    }
}

