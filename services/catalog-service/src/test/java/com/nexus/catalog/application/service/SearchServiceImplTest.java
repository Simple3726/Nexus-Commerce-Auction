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
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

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
    void searchProducts_returnsEmptyWhenNoProductsFound_T11() {
        SearchProductQuery query = new SearchProductQuery(
                "nonexistent", null, null, null, null, null, "newest", 1, 20
        );

        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class)))
                .thenReturn(Page.empty());

        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        assertThat(envelope.data().items()).isEmpty();
        assertThat(envelope.data().pagination().total()).isZero();
    }

    @Test
    void searchProducts_mapsResultsCorrectly_T01() {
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

        when(categoryRepository.findByIdAndDeletedAtIsNull(categoryId))
                .thenReturn(Optional.of(category));
        when(categoryRepository.findByParentIdAndStatusAndDeletedAtIsNull(categoryId, "ACTIVE"))
                .thenReturn(Collections.emptyList());
        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class)))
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
    void searchProducts_parentCategoryExpandsDescendants_T04() {
        UUID parentCatId = UUID.randomUUID();
        UUID childCatId = UUID.randomUUID();
        UUID grandchildCatId = UUID.randomUUID();

        CategoryJpaEntity parentCat = CategoryJpaEntity.builder().id(parentCatId).name("Electronics").status("ACTIVE").build();
        CategoryJpaEntity childCat = CategoryJpaEntity.builder().id(childCatId).parentId(parentCatId).name("Audio").status("ACTIVE").build();
        CategoryJpaEntity grandchildCat = CategoryJpaEntity.builder().id(grandchildCatId).parentId(childCatId).name("Headphones").status("ACTIVE").build();

        when(categoryRepository.findByIdAndDeletedAtIsNull(parentCatId)).thenReturn(Optional.of(parentCat));
        when(categoryRepository.findByParentIdAndStatusAndDeletedAtIsNull(parentCatId, "ACTIVE")).thenReturn(List.of(childCat));
        when(categoryRepository.findByParentIdInAndStatusAndDeletedAtIsNull(List.of(childCatId), "ACTIVE")).thenReturn(List.of(grandchildCat));
        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class))).thenReturn(Page.empty());

        SearchProductQuery query = new SearchProductQuery(null, parentCatId, null, null, null, null, "newest", 1, 20);
        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        verify(categoryRepository).findByParentIdAndStatusAndDeletedAtIsNull(parentCatId, "ACTIVE");
        verify(categoryRepository).findByParentIdInAndStatusAndDeletedAtIsNull(List.of(childCatId), "ACTIVE");
    }

    @Test
    void searchProducts_selectedInactiveCategory_returnsEmptyResult_T06() {
        UUID inactiveCatId = UUID.randomUUID();
        CategoryJpaEntity inactiveCat = CategoryJpaEntity.builder().id(inactiveCatId).name("Old Tech").status("INACTIVE").build();

        when(categoryRepository.findByIdAndDeletedAtIsNull(inactiveCatId)).thenReturn(Optional.of(inactiveCat));

        SearchProductQuery query = new SearchProductQuery(null, inactiveCatId, null, null, null, null, "newest", 1, 20);
        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        assertThat(envelope.data().items()).isEmpty();
        assertThat(envelope.data().pagination().total()).isZero();
        verify(productRepository, never()).searchProducts(any(), any(), any());
    }

    @Test
    void searchProducts_invalidPriceBounds_throwsInvalidRequest_T09() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, BigDecimal.valueOf(500000), BigDecimal.valueOf(100000), null, null, "newest", 1, 20
        );

        assertThatThrownBy(() -> searchService.searchProducts(query))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> {
                    assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.INVALID_REQUEST);
                    assertThat(e.getMessage()).contains("minPrice cannot be greater than maxPrice");
                });
    }

    @Test
    void searchProducts_unsupportedSort_throwsInvalidRequest_T10() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, null, null, null, null, "unsupported_order", 1, 20
        );

        assertThatThrownBy(() -> searchService.searchProducts(query))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void searchProducts_popularSort_prioritizesAuctions_T15() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, null, null, null, null, "popular", 1, 20
        );
        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class)))
                .thenReturn(Page.empty());

        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(productRepository).searchProducts(any(), any(), pageableCaptor.capture());

        Sort sort = pageableCaptor.getValue().getSort();
        assertThat(sort.getOrderFor("isAuctionEnabled")).isNotNull();
        assertThat(sort.getOrderFor("isAuctionEnabled").getDirection()).isEqualTo(Sort.Direction.DESC);
        assertThat(sort.getOrderFor("createdAt")).isNotNull();
        assertThat(sort.getOrderFor("createdAt").getDirection()).isEqualTo(Sort.Direction.DESC);
        assertThat(sort.getOrderFor("id")).isNotNull();
        assertThat(sort.getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.ASC);
    }

    @Test
    void searchProducts_stableTieBreakSorting_T12() {
        SearchProductQuery query = new SearchProductQuery(null, null, null, null, null, null, "newest", 1, 20);
        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class))).thenReturn(Page.empty());

        searchService.searchProducts(query);

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(productRepository).searchProducts(any(), any(), pageableCaptor.capture());

        Sort sort = pageableCaptor.getValue().getSort();
        assertThat(sort.getOrderFor("createdAt")).isNotNull();
        assertThat(sort.getOrderFor("createdAt").getDirection()).isEqualTo(Sort.Direction.DESC);
        assertThat(sort.getOrderFor("id")).isNotNull();
        assertThat(sort.getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.ASC);
    }

    @Test
    void searchProducts_readOnlyGuarantee_T16() {
        SearchProductQuery query = new SearchProductQuery(null, null, null, null, null, null, "newest", 1, 20);
        when(productRepository.searchProducts(any(SearchProductQuery.class), any(), any(Pageable.class))).thenReturn(Page.empty());

        searchService.searchProducts(query);

        verify(productRepository, never()).save(any());
        verify(productRepository, never()).delete(any(ProductJpaEntity.class));
        verify(categoryRepository, never()).save(any());
    }
}
