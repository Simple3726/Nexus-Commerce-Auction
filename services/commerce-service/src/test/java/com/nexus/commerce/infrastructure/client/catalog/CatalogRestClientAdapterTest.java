package com.nexus.commerce.infrastructure.client.catalog;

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
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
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
        RestClient.RequestHeadersUriSpec requestHeadersUriSpec2 = mock(RestClient.RequestHeadersUriSpec.class);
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
}
