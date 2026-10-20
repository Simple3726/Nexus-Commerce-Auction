package com.nexus.catalog.infrastructure.client;

import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Uses the User Service admin detail API as the source of truth for an
 * administrator-selected Product seller. The caller's already-validated ADMIN
 * bearer token is forwarded so User Service authenticates the same actor.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class UserServiceSellerVerificationClient implements SellerVerificationService {

    private final RestClient userServiceRestClient;

    @Override
    public void requireActiveSeller(UUID sellerId, String actorAccessToken) {
        if (sellerId == null || actorAccessToken == null || actorAccessToken.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "sellerId and an authenticated actor are required");
        }

        try {
            ApiResponse<UserDetail> response = userServiceRestClient.get()
                    .uri("/api/v1/admin/users/{sellerId}", sellerId)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + actorAccessToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() { });

            UserDetail user = response != null && response.success() ? response.data() : null;
            if (user == null || !sellerId.equals(user.id())) {
                throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE,
                        "User Service returned an invalid seller verification response");
            }
            if (!"SELLER".equalsIgnoreCase(user.role()) || !"ACTIVE".equalsIgnoreCase(user.status())) {
                throw new BusinessException(CatalogErrorCode.TARGET_SELLER_INVALID,
                        "Target user must be an active SELLER");
            }
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                throw new BusinessException(CatalogErrorCode.TARGET_SELLER_NOT_FOUND);
            }
            log.warn("User Service rejected seller verification for seller {} with status {}", sellerId, ex.getStatusCode());
            throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("User Service is unavailable while verifying seller {}", sellerId, ex);
            throw new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE);
        }
    }

    private record UserDetail(UUID id, String role, String status) {
    }
}
