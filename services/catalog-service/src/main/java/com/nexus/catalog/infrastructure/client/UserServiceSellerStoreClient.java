package com.nexus.catalog.infrastructure.client;

import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserServiceSellerStoreClient implements SellerStoreDirectoryService {

    private final RestClient userServiceRestClient;

    @Override
    public SellerStoreProfile getSellerStore(UUID sellerId) {
        if (sellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "sellerId is required");
        }

        try {
            ApiResponse<RemoteSellerStoreResponse> response = userServiceRestClient.get()
                    .uri("/api/v1/users/{sellerId}/store", sellerId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            RemoteSellerStoreResponse data = response != null && response.success() ? response.data() : null;
            if (data == null || data.seller() == null || data.store() == null) {
                throw new BusinessException(CatalogErrorCode.STORE_NOT_FOUND, "Seller or store not found");
            }

            return new SellerStoreProfile(
                    new SellerStoreProfile.SellerProfile(data.seller().id(), data.seller().name(), data.seller().avatar()),
                    new SellerStoreProfile.StoreProfile(data.store().id(), data.store().name(), data.store().averageRating(), data.store().totalReviews())
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                String responseBody = ex.getResponseBodyAsString();
                if (responseBody != null && responseBody.contains("USR_STORE_NOT_FOUND")) {
                    throw new BusinessException(CatalogErrorCode.STORE_NOT_FOUND, "Store not found for seller");
                }
                throw new BusinessException(CatalogErrorCode.TARGET_SELLER_NOT_FOUND, "Seller not found");
            }
            log.warn("User Service rejected seller store lookup for seller {} with status {}", sellerId, ex.getStatusCode());
            throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE, "User Service unavailable");
        } catch (RestClientException ex) {
            log.warn("User Service is unavailable while fetching store for seller {}", sellerId, ex);
            throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE, "User Service unavailable");
        }
    }

    private record RemoteSellerStoreResponse(
            RemoteSellerDto seller,
            RemoteStoreDto store
    ) {
        private record RemoteSellerDto(UUID id, String name, String avatar) {}
        private record RemoteStoreDto(UUID id, String name, Double averageRating, Long totalReviews) {}
    }
}

