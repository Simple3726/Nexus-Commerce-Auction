package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.common.exception.BusinessException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceImplTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private ProductVariantJpaRepository variantRepository;

    @Mock
    private ProductImageJpaRepository imageRepository;

    @Mock
    private CatalogOutboxPublisher outboxPublisher;

    @InjectMocks
    private ProductServiceImpl productService;

    @Test
    void updateProduct_whenOnlyStatusIsProvided_preservesProductDetails() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(),
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE));

        assertThat(response.status()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(response.name()).isEqualTo("Original name");
        assertThat(response.description()).isEqualTo("Original description");
        assertThat(response.displayPrice()).isEqualByComparingTo("125000");
        assertThat(response.categoryId()).isEqualTo(product.getCategoryId());
        verify(categoryRepository, never()).existsById(any());
        verify(productRepository).save(product);
    }

    @Test
    void updateProductRequest_allowsOmittedNameButRejectsBlankName() {
        UpdateProductRequest statusOnlyRequest = new UpdateProductRequest(
                null, null, null, null, null, null, null, ProductStatus.ACTIVE);
        UpdateProductRequest blankNameRequest = new UpdateProductRequest(
                null, "   ", null, null, null, null, null, null);
        UpdateProductRequest negativePriceRequest = new UpdateProductRequest(
                null, null, null, null, new BigDecimal("-1"), null, null, null);

        assertThat(validator.validate(statusOnlyRequest)).isEmpty();
        assertThat(validator.validate(blankNameRequest))
                .extracting(violation -> violation.getPropertyPath().toString())
                .containsExactly("name");
        assertThat(validator.validate(negativePriceRequest))
                .extracting(violation -> violation.getPropertyPath().toString())
                .containsExactly("displayPrice");
    }

    @Test
    void updateProduct_whenOnlyNameIsProvided_preservesOtherFields() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(),
                new UpdateProductRequest(null, "Renamed product", null, null, null, null, null, null));

        assertThat(response.name()).isEqualTo("Renamed product");
        assertThat(response.description()).isEqualTo("Original description");
        assertThat(response.displayPrice()).isEqualByComparingTo("125000");
        assertThat(response.status()).isEqualTo(ProductStatus.DRAFT);
        verify(productRepository).save(product);
    }

    @Test
    void deleteProduct_marksProductAsSoftDeleted() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        productService.deleteProduct(product.getId());

        assertThat(product.getDeletedAt()).isNotNull();
        verify(productRepository).save(product);
        verify(outboxPublisher).publish(eq("catalog.product_deleted.v1"), eq(product.getId()), any());
    }

    @Test
    void updateProduct_throwsWhenUserNotOwnerAndNotAdmin() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        UUID otherUserId = UUID.randomUUID();
        UpdateProductRequest request = new UpdateProductRequest(null, "New Name", null, null, null, null, null, null);

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), otherUserId, false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS));
    }

    @Test
    void deleteProduct_throwsWhenUserNotOwnerAndNotAdmin() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        UUID otherUserId = UUID.randomUUID();

        assertThatThrownBy(() -> productService.deleteProduct(product.getId(), otherUserId, false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS));
    }

    @Test
    void createProduct_throwsWhenCategoryInactive() {
        UUID categoryId = UUID.randomUUID();
        CategoryJpaEntity inactiveCategory = CategoryJpaEntity.builder()
                .id(categoryId)
                .name("Inactive Category")
                .level(1)
                .status("INACTIVE")
                .build();
        when(categoryRepository.findById(categoryId)).thenReturn(Optional.of(inactiveCategory));

        com.nexus.catalog.application.dto.request.CreateProductRequest request =
                new com.nexus.catalog.application.dto.request.CreateProductRequest(
                        categoryId,
                        UUID.randomUUID(),
                        "Test Product",
                        "Description",
                        ProductCondition.NEW,
                        new BigDecimal("100000"),
                        "VND",
                        false
                );

        assertThatThrownBy(() -> productService.createProduct(request))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
    }

    private ProductJpaEntity product() {
        return ProductJpaEntity.builder()
                .id(UUID.randomUUID())
                .categoryId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .name("Original name")
                .description("Original description")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("125000"))
                .currency("VND")
                .isAuctionEnabled(false)
                .status(ProductStatus.DRAFT)
                .build();
    }
}
