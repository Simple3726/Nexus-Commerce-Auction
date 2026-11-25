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
}
