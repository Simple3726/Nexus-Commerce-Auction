package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.*;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SearchServiceImplTest {

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private ProductVariantJpaRepository variantRepository;

    @Mock
    private ProductImageJpaRepository imageRepository;

    @InjectMocks
    private SearchServiceImpl searchService;

    @Test
    void searchProducts_returnsEmptyWhenNoProductsFound() {
        SearchProductQuery query = new SearchProductQuery(
                "nonexistent", null, null, null, null, null, "newest", 1, 20
        );

        when(productRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(Page.empty());

        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        assertThat(envelope.data().items()).isEmpty();
        assertThat(envelope.data().pagination().total()).isZero();
    }

    @Test
    void searchProducts_mapsResultsCorrectly() {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        ProductJpaEntity product = ProductJpaEntity.builder()
                .id(productId)
                .categoryId(categoryId)
                .sellerId(sellerId)
                .name("Mechanical Keyboard")
                .description("Custom RGB Keyboard")
                .condition(ProductCondition.NEW)
                .displayPrice(BigDecimal.valueOf(2500000))
                .currency("VND")
                .isAuctionEnabled(false)
                .status(ProductStatus.ACTIVE)
                .build();

        CategoryJpaEntity category = CategoryJpaEntity.builder()
                .id(categoryId)
                .name("Accessories")
                .status("ACTIVE")
                .build();

        ProductVariantJpaEntity variant = ProductVariantJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .sku("KEYBOARD-RGB")
                .variantName("Default RGB")
                .price(BigDecimal.valueOf(2500000))
                .status("ACTIVE")
                .build();

        ProductImageJpaEntity image = ProductImageJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .imageUrl("https://cdn.example.com/kbd.jpg")
                .isPrimary(true)
                .sortOrder(0)
                .build();

        when(productRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(product)));
        when(categoryRepository.findAllById(Set.of(categoryId)))
                .thenReturn(List.of(category));
        when(variantRepository.findByProductIdInAndDeletedAtIsNull(List.of(productId)))
                .thenReturn(List.of(variant));
        when(imageRepository.findByProductIdInOrderBySortOrderAscIdAsc(List.of(productId)))
                .thenReturn(List.of(image));

        SearchProductQuery query = new SearchProductQuery(
                "keyboard", categoryId, BigDecimal.valueOf(1000000), BigDecimal.valueOf(3000000),
                ProductCondition.NEW, false, "price_asc", 1, 20
        );

        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        assertThat(envelope.data().items()).hasSize(1);
        assertThat(envelope.data().items().get(0).id()).isEqualTo(productId);
        assertThat(envelope.data().items().get(0).name()).isEqualTo("Mechanical Keyboard");
        assertThat(envelope.data().items().get(0).thumbnail()).isEqualTo("https://cdn.example.com/kbd.jpg");
        assertThat(envelope.data().items().get(0).category().name()).isEqualTo("Accessories");
        assertThat(envelope.data().items().get(0).isAuctionEnabled()).isFalse();
    }

    @Test
    void searchProducts_unsupportedSort_throwsInvalidRequest() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, null, null, null, null, "invalid_sort_type", 1, 20
        );

        assertThatThrownBy(() -> searchService.searchProducts(query))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }
}
