package com.nexus.commerce.infrastructure.client.catalog;

import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogProductDto;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogVariantDto;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CatalogRestClientAdapterTest {

    @Mock
    private RestClient restClient;

    @InjectMocks
    private CatalogRestClientAdapter catalogRestClientAdapter;

    @Test
    @DisplayName("getVariantDetails successfully resolves variant when product and variant exist")
    void getVariantDetails_success() {
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String sku = "NX-AUD-8821";

        // Mock RestClient call for Product
        RestClient.RequestHeadersUriSpec requestHeadersUriSpec1 = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec requestHeadersSpec1 = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec responseSpec1 = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec1);
        when(requestHeadersUriSpec1.uri(eq("/api/v1/products/{productId}"), eq(productId))).thenReturn(requestHeadersSpec1);
        when(requestHeadersSpec1.retrieve()).thenReturn(responseSpec1);
        when(responseSpec1.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(new CatalogProductDto(productId, sellerId, "ACTIVE"), "trace-1"));

        // Mock RestClient call for Variants
        RestClient.RequestHeadersSpec requestHeadersSpec2 = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec responseSpec2 = mock(RestClient.ResponseSpec.class);

        when(requestHeadersUriSpec1.uri(eq("/api/v1/products/{productId}/variants"), eq(productId))).thenReturn(requestHeadersSpec2);
        when(requestHeadersSpec2.retrieve()).thenReturn(responseSpec2);
        CatalogVariantDto variantDto = new CatalogVariantDto(
                skuId, productId, sku, "Variant 1", BigDecimal.valueOf(8500000), "ACTIVE"
        );
        when(responseSpec2.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(List.of(variantDto), "trace-1"));

        CatalogVariantDetails details = catalogRestClientAdapter.getVariantDetails(productId, sku);

        assertThat(details).isNotNull();
        assertThat(details.productId()).isEqualTo(productId);
        assertThat(details.skuId()).isEqualTo(skuId);
        assertThat(details.sellerId()).isEqualTo(sellerId);
        assertThat(details.sku()).isEqualTo(sku);
        assertThat(details.price()).isEqualByComparingTo(BigDecimal.valueOf(8500000));
        assertThat(details.productStatus()).isEqualTo("ACTIVE");
        assertThat(details.variantStatus()).isEqualTo("ACTIVE");
    }

    @Test
    @DisplayName("getVariantDetails throws CATALOG_SERVICE_UNAVAILABLE when catalog service is down")
    void getVariantDetails_serviceDown_throwsUnavailable() {
        UUID productId = UUID.randomUUID();
        String sku = "NX-AUD-8821";

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(productId)))
                .thenThrow(new ResourceAccessException("Connection refused"));

        assertThatThrownBy(() -> catalogRestClientAdapter.getVariantDetails(productId, sku))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
    }

    @Test
    @DisplayName("getPropertyDetails maps Catalog product response to CatalogPropertyDetails")
    void getPropertyDetails_success() {
        UUID id = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec requestHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec responseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(id.toString()))).thenReturn(requestHeadersSpec);
        when(requestHeadersSpec.retrieve()).thenReturn(responseSpec);

        CatalogProductDto dto = new CatalogProductDto(
                id,
                sellerId,
                "ACTIVE",
                "Căn hộ 2PN Vinhomes",
                new BigDecimal("4500000000"),
                "Q.9, TP.HCM",
                2,
                2,
                "68m2",
                true
        );
        when(responseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(dto, "trace-re-1"));

        CatalogPropertyDetails details = catalogRestClientAdapter.getPropertyDetails(id.toString());

        assertThat(details).isNotNull();
        assertThat(details.propertyId()).isEqualTo(id.toString());
        assertThat(details.title()).isEqualTo("Căn hộ 2PN Vinhomes");
        assertThat(details.price()).isEqualByComparingTo("4500000000");
        assertThat(details.location()).isEqualTo("Q.9, TP.HCM");
        assertThat(details.beds()).isEqualTo(2);
        assertThat(details.baths()).isEqualTo(2);
        assertThat(details.area()).isEqualTo("68m2");
        assertThat(details.status()).isEqualTo("ACTIVE");
    }

    @Test
    @DisplayName("getPropertyDetails throws RE_PROPERTY_NOT_FOUND when Catalog returns 404")
    void getPropertyDetails_notFound_throwsRePropertyNotFound() {
        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq("prop-404")))
                .thenThrow(HttpClientErrorException.create(
                        HttpStatus.NOT_FOUND, "Not Found", HttpHeaders.EMPTY, new byte[0], StandardCharsets.UTF_8
                ));

        assertThatThrownBy(() -> catalogRestClientAdapter.getPropertyDetails("prop-404"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
    }

    @Test
    @DisplayName("getPropertyDetails throws CATALOG_SERVICE_UNAVAILABLE when Catalog connection fails")
    void getPropertyDetails_serviceDown_throwsUnavailable() {
        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq("prop-101")))
                .thenThrow(new ResourceAccessException("Connection refused"));

        assertThatThrownBy(() -> catalogRestClientAdapter.getPropertyDetails("prop-101"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
    }

    @Test
    @DisplayName("getVariantDetailsById caches product and variants to avoid duplicate HTTP requests for the same productId")
    void getVariantDetailsById_shouldReuseCachedProductAndVariants() {
        UUID productId = UUID.randomUUID();
        UUID skuId1 = UUID.randomUUID();
        UUID skuId2 = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec productHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec productResponseSpec = mock(RestClient.ResponseSpec.class);
        RestClient.RequestHeadersSpec variantsHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec variantsResponseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(productId))).thenReturn(productHeadersSpec);
        when(productHeadersSpec.retrieve()).thenReturn(productResponseSpec);
        when(productResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(new CatalogProductDto(productId, sellerId, "ACTIVE"), "trace-p1"));

        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}/variants"), eq(productId))).thenReturn(variantsHeadersSpec);
        when(variantsHeadersSpec.retrieve()).thenReturn(variantsResponseSpec);
        CatalogVariantDto v1 = new CatalogVariantDto(skuId1, productId, "SKU-1", "Red", BigDecimal.valueOf(100000), "ACTIVE");
        CatalogVariantDto v2 = new CatalogVariantDto(skuId2, productId, "SKU-2", "Blue", BigDecimal.valueOf(120000), "ACTIVE");
        when(variantsResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(List.of(v1, v2), "trace-v1"));

        var res1 = catalogRestClientAdapter.getVariantDetailsById(productId, skuId1);
        var res2 = catalogRestClientAdapter.getVariantDetailsById(productId, skuId2);

        assertThat(res1).isPresent();
        assertThat(res1.get().sku()).isEqualTo("SKU-1");
        assertThat(res2).isPresent();
        assertThat(res2.get().sku()).isEqualTo("SKU-2");

        // Verify product and variants endpoints were called only once despite 2 variant lookups on the same productId
        org.mockito.Mockito.verify(requestHeadersUriSpec, org.mockito.Mockito.times(1))
                .uri(eq("/api/v1/products/{productId}"), eq(productId));
        org.mockito.Mockito.verify(requestHeadersUriSpec, org.mockito.Mockito.times(1))
                .uri(eq("/api/v1/products/{productId}/variants"), eq(productId));
    }

    @Test
    @DisplayName("getProductCategory resolves nested category object from public product detail")
    void getProductCategory_resolvesNestedCategoryObject() {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec productHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec productResponseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(productId))).thenReturn(productHeadersSpec);
        when(productHeadersSpec.retrieve()).thenReturn(productResponseSpec);

        CatalogProductDto dto = new CatalogProductDto(
                productId,
                sellerId,
                "ACTIVE",
                "Vintage Audio DAC",
                new BigDecimal("1200000"),
                null,
                null,
                null,
                null,
                false,
                null,
                null,
                null,
                null,
                null,
                new CatalogProductDto.CatalogCategoryBriefDto(categoryId, "Thiết bị âm thanh")
        );
        when(productResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(dto, "trace-cat-1"));

        var result = catalogRestClientAdapter.getProductCategory(productId);

        assertThat(result).isPresent();
        assertThat(result.get().categoryId()).isEqualTo(categoryId);
        assertThat(result.get().categoryName()).isEqualTo("Thiết bị âm thanh");
    }

    @Test
    @DisplayName("getProductCategories fetches internal batch endpoint with X-Internal-Token")
    void getProductCategories_batchInternalEndpoint() {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec batchHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec batchResponseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(
                eq("/api/v1/internal/catalog/products/categories?productIds={ids}"),
                eq(productId.toString())))
                .thenReturn(batchHeadersSpec);
        when(batchHeadersSpec.header(eq("X-Internal-Token"), any())).thenReturn(batchHeadersSpec);
        when(batchHeadersSpec.retrieve()).thenReturn(batchResponseSpec);

        var item = new CatalogRestClientAdapter.InternalProductCategoryItemDto(productId, categoryId, "Đồng hồ");
        when(batchResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(List.of(item), "trace-batch-cat"));

        var result = catalogRestClientAdapter.getProductCategories(List.of(productId));

        assertThat(result).containsKey(productId);
        assertThat(result.get(productId).categoryId()).isEqualTo(categoryId);
        assertThat(result.get(productId).categoryName()).isEqualTo("Đồng hồ");
    }

    @Test
    @DisplayName("getProductPrimaryImageUrl picks primary image and reuses cached product after category lookup")
    void getProductPrimaryImageUrl_prefersPrimaryImageAndReusesCache() {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec productHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec productResponseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(productId))).thenReturn(productHeadersSpec);
        when(productHeadersSpec.retrieve()).thenReturn(productResponseSpec);

        CatalogProductDto dto = new CatalogProductDto(
                productId,
                sellerId,
                "ACTIVE",
                "Áo Thun Lạnh Big Size",
                new BigDecimal("270000"),
                null,
                null,
                null,
                null,
                false,
                null,
                null,
                null,
                categoryId,
                "Thời trang",
                null,
                null,
                List.of(
                        new CatalogProductDto.CatalogImageDto(UUID.randomUUID(), "https://cdn.example.com/secondary.jpg", null, false, 0),
                        new CatalogProductDto.CatalogImageDto(UUID.randomUUID(), "https://cdn.example.com/primary-cover.jpg", null, true, 1)
                )
        );
        when(productResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(dto, "trace-img-1"));

        var category = catalogRestClientAdapter.getProductCategory(productId);
        var imageUrl = catalogRestClientAdapter.getProductPrimaryImageUrl(productId);

        assertThat(category).isPresent();
        assertThat(imageUrl).contains("https://cdn.example.com/primary-cover.jpg");
        org.mockito.Mockito.verify(requestHeadersUriSpec, org.mockito.Mockito.times(1))
                .uri(eq("/api/v1/products/{productId}"), eq(productId));
    }

    @Test
    @DisplayName("getProductPrimaryImageUrl strips oversized #meta=... and #variant=... URL fragments")
    void getProductPrimaryImageUrl_stripsMetaAndVariantFragments() {
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        RestClient.RequestHeadersUriSpec requestHeadersUriSpec = mock(RestClient.RequestHeadersUriSpec.class);
        RestClient.RequestHeadersSpec productHeadersSpec = mock(RestClient.RequestHeadersSpec.class);
        RestClient.ResponseSpec productResponseSpec = mock(RestClient.ResponseSpec.class);

        when(restClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(eq("/api/v1/products/{productId}"), eq(productId))).thenReturn(productHeadersSpec);
        when(productHeadersSpec.retrieve()).thenReturn(productResponseSpec);

        String longMetaPayload = "cp:1500000,w:500,l:20,wi:15,h:10,stocks:" + "AULA-HERO75HE-PINK=100|".repeat(30);
        String rawImageWithMeta = "https://cdn.nexus.vn/products/aula-hero75he.jpg#meta=" + longMetaPayload;

        CatalogProductDto dto = new CatalogProductDto(
                productId,
                sellerId,
                "ACTIVE",
                "Bàn Phím Cơ AULA HERO75HE Gaming 3 Modes",
                new BigDecimal("1234000"),
                null,
                null,
                null,
                null,
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                List.of(
                        new CatalogProductDto.CatalogImageDto(UUID.randomUUID(), rawImageWithMeta, null, true, 0)
                )
        );
        when(productResponseSpec.body(any(ParameterizedTypeReference.class)))
                .thenReturn(ApiResponse.ok(dto, "trace-img-meta"));

        var imageUrl = catalogRestClientAdapter.getProductPrimaryImageUrl(productId);

        assertThat(imageUrl).contains("https://cdn.nexus.vn/products/aula-hero75he.jpg");
    }
}
