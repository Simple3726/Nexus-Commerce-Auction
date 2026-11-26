package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductPublicCategoryRow;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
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

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SearchServiceImplTest {

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private ProductVariantJpaRepository variantRepository;

    @Mock
    private ProductImageJpaRepository imageRepository;

    @InjectMocks
    private SearchServiceImpl searchService;

    @Test
    void searchProductsReturnsEmptyWhenNoPublicProductsFound() {
        SearchProductQuery query = new SearchProductQuery(
                "nonexistent", null, null, null, null, null, null, null, "newest", 1, 20
        );
        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(Page.empty());

        ProductListEnvelope envelope = searchService.searchProducts(query);

        assertThat(envelope.success()).isTrue();
        assertThat(envelope.data().items()).isEmpty();
        assertThat(envelope.data().pagination().total()).isZero();
    }

    @Test
    void searchProductsUsesPublicMembershipCategoryAndDisplayPriceNotVariantPrice() {
        UUID productId = UUID.randomUUID();
        UUID legacyCategoryId = UUID.randomUUID();
        UUID publicCategoryId = UUID.randomUUID();
        ProductJpaEntity product = ProductJpaEntity.builder()
                .id(productId)
                .categoryId(legacyCategoryId)
                .sellerId(UUID.randomUUID())
                .name("Mechanical Keyboard")
                .description("Custom RGB Keyboard")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("2500000"))
                .currency("VND")
                .isAuctionEnabled(false)
                .status(ProductStatus.ACTIVE)
                .build();
        ProductVariantJpaEntity variant = ProductVariantJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .sku("KEYBOARD-RGB")
                .variantName("Default RGB")
                .price(new BigDecimal("1"))
                .status("ACTIVE")
                .build();
        ProductImageJpaEntity image = ProductImageJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .imageUrl("https://cdn.example.com/kbd.jpg")
                .isPrimary(true)
                .sortOrder(0)
                .build();

        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(product)));
        when(productRepository.findPublicCategoriesForProducts(List.of(productId), 3))
                .thenReturn(List.of(new ProductPublicCategoryRow(productId, publicCategoryId, "Accessories")));
        when(variantRepository.findByProductIdInAndDeletedAtIsNull(List.of(productId)))
                .thenReturn(List.of(variant));
        when(imageRepository.findByProductIdInOrderBySortOrderAscIdAsc(List.of(productId)))
                .thenReturn(List.of(image));

        ProductListEnvelope envelope = searchService.searchProducts(new SearchProductQuery(
                "keyboard", null, new BigDecimal("1000000"), new BigDecimal("3000000"),
                ProductCondition.NEW, false, null, null, "price_asc", 1, 20
        ));

        assertThat(envelope.data().items()).singleElement().satisfies(card -> {
            assertThat(card.category().id()).isEqualTo(publicCategoryId);
            assertThat(card.category().id()).isNotEqualTo(legacyCategoryId);
            assertThat(card.displayPrice()).isEqualByComparingTo("2500000");
            assertThat(card.thumbnail()).isEqualTo("https://cdn.example.com/kbd.jpg");
        });
    }

    @Test
    void searchProductsDelegatesCategoryDescendantAndAncestorEligibilityToPublicQuery() {
        UUID categoryId = UUID.randomUUID();
        SearchProductQuery query = new SearchProductQuery(
                null, categoryId, null, null, null, null, null, null, "newest", 1, 20
        );
        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(Page.empty());

        searchService.searchProducts(query);

        ArgumentCaptor<SearchProductQuery> queryCaptor = ArgumentCaptor.forClass(SearchProductQuery.class);
        verify(productRepository).searchPublicProducts(queryCaptor.capture(), anyInt(), any(Pageable.class));
        assertThat(queryCaptor.getValue().categoryId()).isEqualTo(categoryId);
    }

    @Test
    void searchProductsRejectsInvalidPriceBounds() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, new BigDecimal("500000"), new BigDecimal("100000"), null, null, null, null, "newest", 1, 20
        );

        assertThatThrownBy(() -> searchService.searchProducts(query))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void searchProductsRejectsUnsupportedSortBeforeQueryingDatabase() {
        SearchProductQuery query = new SearchProductQuery(
                null, null, null, null, null, null, null, null, "unsupported_order", 1, 20
        );

        assertThatThrownBy(() -> searchService.searchProducts(query))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verify(productRepository, never()).searchPublicProducts(any(), anyInt(), any(Pageable.class));
    }

    @Test
    void searchProductsNeverWrites() {
        SearchProductQuery query = new SearchProductQuery(null, null, null, null, null, null, null, null, "newest", 1, 20);
        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(Page.empty());

        searchService.searchProducts(query);

        verify(productRepository, never()).save(any());
        verify(productRepository, never()).delete(any(ProductJpaEntity.class));
    }

    @Test
    void searchProductQuery_normalizesMultipleWhitespaceAndTrims() {
        SearchProductQuery query = new SearchProductQuery(
                "   vintage     chronograph   seiko   ", null, null, null, null, null, null, null, "newest", 1, 20
        );
        assertThat(query.q()).isEqualTo("vintage chronograph seiko");
    }

    @Test
    void searchProductQuery_convertsBlankToNull() {
        SearchProductQuery query = new SearchProductQuery(
                "     ", null, null, null, null, null, null, null, "newest", 1, 20
        );
        assertThat(query.q()).isNull();
    }

    @Test
    void searchProducts_forwardsNormalizedQueryToRepository() {
        SearchProductQuery query = new SearchProductQuery(
                "  vin   tage  ", null, null, null, null, null, null, null, "newest", 1, 20
        );
        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(Page.empty());

        searchService.searchProducts(query);

        ArgumentCaptor<SearchProductQuery> queryCaptor = ArgumentCaptor.forClass(SearchProductQuery.class);
        verify(productRepository).searchPublicProducts(queryCaptor.capture(), anyInt(), any(Pageable.class));
        assertThat(queryCaptor.getValue().q()).isEqualTo("vin tage");
    }

    @Test
    void autocomplete_normalizesUnicodeNfdWhitespaceAndCapsLength() {
        String nfdQuery = java.text.Normalizer.normalize("  Đồng   hồ  ", java.text.Normalizer.Form.NFD);
        when(productRepository.findSuggestedKeywords("Đồng hồ", 5)).thenReturn(List.of("Đồng hồ Casio G-Shock"));
        when(productRepository.findAutocompleteProducts("Đồng hồ", 4)).thenReturn(List.of());

        var res = searchService.autocomplete(nfdQuery);

        assertThat(res.keywords()).containsExactly("Đồng hồ Casio G-Shock");
        assertThat(res.products()).isEmpty();
    }

    @Test
    void autocomplete_returnsEmptyOnBlankInputWithoutQueryingRepository() {
        var res = searchService.autocomplete("   \t  ");

        assertThat(res.keywords()).isEmpty();
        assertThat(res.products()).isEmpty();
        verify(productRepository, never()).findSuggestedKeywords(any(), anyInt());
        verify(productRepository, never()).findAutocompleteProducts(any(), anyInt());
    }

    @Test
    void searchProducts_forwardsSellerIdFilterToRepository() {
        UUID sellerId = UUID.randomUUID();
        SearchProductQuery query = new SearchProductQuery(
                null, null, null, null, null, null, null, sellerId, "newest", 1, 12
        );
        when(productRepository.searchPublicProducts(any(), anyInt(), any(Pageable.class)))
                .thenReturn(Page.empty());

        searchService.searchProducts(query);

        ArgumentCaptor<SearchProductQuery> queryCaptor = ArgumentCaptor.forClass(SearchProductQuery.class);
        verify(productRepository).searchPublicProducts(queryCaptor.capture(), anyInt(), any(Pageable.class));
        assertThat(queryCaptor.getValue().sellerId()).isEqualTo(sellerId);
    }

    @Test
    void autocomplete_truncatesQueriesOver200CharsWhileSearchProductsRejectsThem() {
        String longQuery = "a".repeat(250);
        String expected200 = "a".repeat(200);
        when(productRepository.findSuggestedKeywords(expected200, 5)).thenReturn(List.of());
        when(productRepository.findAutocompleteProducts(expected200, 4)).thenReturn(List.of());

        var res = searchService.autocomplete(longQuery);
        assertThat(res.keywords()).isEmpty();
        verify(productRepository).findSuggestedKeywords(expected200, 5);
        verify(productRepository).findAutocompleteProducts(expected200, 4);

        SearchProductQuery searchQuery = new SearchProductQuery(
                longQuery, null, null, null, null, null, null, null, "newest", 1, 20
        );
        assertThatThrownBy(() -> searchService.searchProducts(searchQuery))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }
}
