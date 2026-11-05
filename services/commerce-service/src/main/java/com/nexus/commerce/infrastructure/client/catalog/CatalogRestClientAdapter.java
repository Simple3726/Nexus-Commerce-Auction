package com.nexus.commerce.infrastructure.client.catalog;

import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogProductDto;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogVariantDto;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class CatalogRestClientAdapter implements CatalogClientPort {

    private final RestClient catalogRestClient;

    @Override
    public CatalogVariantDetails getVariantDetails(UUID productId, String sku) {
        if (productId == null || sku == null || sku.isBlank()) {
            throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND);
        }

        try {
            // 1. Fetch Product
            ApiResponse<CatalogProductDto> productResponse = catalogRestClient.get()
                    .uri("/api/v1/products/{productId}", productId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            CatalogProductDto product = productResponse != null && productResponse.success()
                    ? productResponse.data() : null;

            if (product == null || product.id() == null) {
                throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE);
            }

            // 2. Fetch Variants
            ApiResponse<List<CatalogVariantDto>> variantsResponse = catalogRestClient.get()
                    .uri("/api/v1/products/{productId}/variants", productId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            List<CatalogVariantDto> variants = variantsResponse != null && variantsResponse.success() && variantsResponse.data() != null
                    ? variantsResponse.data() : List.of();

            CatalogVariantDto matchedVariant = variants.stream()
                    .filter(v -> sku.equalsIgnoreCase(v.sku()))
                    .findFirst()
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND));

            return new CatalogVariantDetails(
                    productId,
                    matchedVariant.id(),
                    product.sellerId(),
                    matchedVariant.sku(),
                    matchedVariant.price(),
                    "VND",
                    product.status(),
                    matchedVariant.status(),
                    product.name(),
                    matchedVariant.variantName()
            );

        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE);
            }
            log.warn("Catalog service returned error: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable: {}", ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }

    @Override
    public Optional<CatalogVariantDetails> getVariantDetailsById(UUID productId, UUID skuId) {
        if (productId == null || skuId == null) {
            return Optional.empty();
        }

        try {
            ApiResponse<List<CatalogVariantDto>> variantsResponse = catalogRestClient.get()
                    .uri("/api/v1/products/{productId}/variants", productId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            List<CatalogVariantDto> variants = variantsResponse != null && variantsResponse.success() && variantsResponse.data() != null
                    ? variantsResponse.data() : List.of();

            return variants.stream()
                    .filter(v -> skuId.equals(v.id()))
                    .findFirst()
                    .map(v -> new CatalogVariantDetails(
                            productId,
                            v.id(),
                            null,
                            v.sku(),
                            v.price(),
                            "VND",
                            "ACTIVE",
                            v.status(),
                            null,
                            v.variantName()
                    ));
        } catch (RestClientResponseException ex) {
            log.warn("Catalog service returned error while fetching variant by id: status={}", ex.getStatusCode());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable while fetching variant by id: {}", ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }

    @Override
    public CatalogPropertyDetails getPropertyDetails(String propertyId) {
        if (propertyId == null || propertyId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
        }

        String trimmedId = propertyId.trim();
        try {
            ApiResponse<CatalogProductDto> response = catalogRestClient.get()
                    .uri("/api/v1/products/{productId}", trimmedId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            CatalogProductDto product = response != null && response.success()
                    ? response.data() : null;

            if (product == null) {
                throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
            }

            String resolvedId = product.id() != null ? product.id().toString() : trimmedId;
            return new CatalogPropertyDetails(
                    resolvedId,
                    product.name(),
                    product.displayPrice(),
                    product.location(),
                    product.beds(),
                    product.baths(),
                    product.area(),
                    product.status(),
                    product.realEstateCategory(),
                    product.sellerId(),
                    product.agentName(),
                    product.agentPhone(),
                    product.configuredTimeSlots()
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
            }
            log.warn("Catalog service returned error while fetching property {}: status={}", trimmedId, ex.getStatusCode());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable while fetching property {}: {}", trimmedId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }
}
