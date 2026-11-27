package com.nexus.commerce.infrastructure.client.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.InternalTokenAuthenticationFilter;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Internal-authenticated HTTP client resolving authoritative saved addresses from user-service.
 * Fail-closed on token failures, network timeouts, 5xx responses, malformed payloads, or owner mismatches.
 */
@Component
@Slf4j
public class RestUserAddressClientAdapter implements UserAddressClientPort {

    private final RestClient userRestClient;
    private final String internalToken;

    @Autowired
    public RestUserAddressClientAdapter(
            @Qualifier("userRestClient") RestClient userRestClient,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Autowired(required = false) Environment environment
    ) {
        this.userRestClient = userRestClient;
        this.internalToken = internalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, internalToken);
    }

    public RestUserAddressClientAdapter(RestClient userRestClient, String internalToken) {
        this(userRestClient, internalToken, null);
    }

    @Override
    public Optional<UserAddressSnapshot> getUserAddress(UUID userId, UUID addressId) {
        if (userId == null || addressId == null) {
            return Optional.empty();
        }
        if (internalToken == null || internalToken.isBlank()) {
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Missing internal authentication configuration for user-service");
        }

        try {
            JsonNode body = userRestClient.get()
                    .uri("/api/v1/internal/users/{userId}/addresses/{addressId}", userId, addressId)
                    .header(InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            if (body == null || body.isMissingNode()) {
                throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                        "Empty response from user-service internal address API");
            }
            if (!body.path("success").asBoolean(false)) {
                throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                        "Unsuccessful response from user-service internal address API");
            }

            JsonNode data = body.path("data");
            if (data.isMissingNode() || data.isNull()) {
                return Optional.empty();
            }

            return Optional.of(parseSnapshot(userId, addressId, data));
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            if (ex.getStatusCode().value() == HttpStatus.UNAUTHORIZED.value()
                    || ex.getStatusCode().value() == HttpStatus.FORBIDDEN.value()) {
                log.error("Internal authentication rejected by user-service during address lookup: status={}",
                        ex.getStatusCode().value());
            } else {
                log.warn("user-service address lookup failed with status={} for user={} address={}",
                        ex.getStatusCode().value(), userId, addressId);
            }
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Unable to verify saved shipping address at this time");
        } catch (RestClientException ex) {
            log.warn("user-service unreachable during internal address lookup for user={} address={}: {}",
                    userId, addressId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Unable to verify saved shipping address at this time");
        }
    }

    @Override
    public Optional<UserAddressSnapshot> getDefaultUserAddress(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        if (internalToken == null || internalToken.isBlank()) {
            log.warn("Missing internal authentication configuration for user-service default address lookup");
            return Optional.empty();
        }

        try {
            JsonNode body = userRestClient.get()
                    .uri("/api/v1/internal/users/{userId}/addresses/default", userId)
                    .header(InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            if (body == null || body.isMissingNode() || !body.path("success").asBoolean(false)) {
                return Optional.empty();
            }

            JsonNode data = body.path("data");
            if (data.isMissingNode() || data.isNull()) {
                return Optional.empty();
            }

            return Optional.of(parseSnapshot(userId, null, data));
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            log.warn("user-service default address lookup failed with status={} for user={}",
                    ex.getStatusCode().value(), userId);
            return Optional.empty();
        } catch (Exception ex) {
            log.warn("user-service unreachable during default address lookup for user={}: {}",
                    userId, ex.getMessage());
            return Optional.empty();
        }
    }

    private static UserAddressSnapshot parseSnapshot(UUID expectedUserId, UUID expectedAddressId, JsonNode data) {
        UUID returnedUserId = parseUuid(data, "userId");
        UUID returnedAddressId = parseUuid(data, "addressId");
        if (!expectedUserId.equals(returnedUserId)
                || (expectedAddressId != null && !expectedAddressId.equals(returnedAddressId))) {
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "User address lookup returned mismatched identity");
        }

        return new UserAddressSnapshot(
                returnedAddressId,
                returnedUserId,
                textOrNull(data, "addressType"),
                textOrNull(data, "label"),
                textOrNull(data, "recipientName"),
                textOrNull(data, "phoneNumber"),
                textOrNull(data, "streetAddress"),
                textOrNull(data, "addressDetail"),
                textOrNull(data, "ward"),
                textOrNull(data, "province"),
                textOrNull(data, "country"),
                textOrNull(data, "fullAddress"),
                textOrNull(data, "formattedAddress"),
                textOrNull(data, "provinceCode"),
                textOrNull(data, "wardCode"),
                longOrNull(data, "ghnProvinceId"),
                longOrNull(data, "ghnWardId"),
                textOrNull(data, "ghnMappingStatus"),
                textOrNull(data, "adminCatalogVersion"),
                textOrNull(data, "verificationStatus"),
                textOrNull(data, "verificationProvider"),
                textOrNull(data, "locationPrecision"),
                textOrNull(data, "spatialVerificationStatus"),
                instantOrNull(data, "verifiedAt"),
                textOrNull(data, "verifiedStreetAddress"),
                decimalOrNull(data, "latitude"),
                decimalOrNull(data, "longitude"),
                textOrNull(data, "providerPlaceId"),
                textOrNull(data, "mapProvider"),
                boolOrNull(data, "isDefault")
        );
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull()) {
            return null;
        }
        String text = value.asText(null);
        return (text == null || text.isBlank()) ? null : text.trim();
    }

    private static UUID parseUuid(JsonNode node, String field) {
        String text = textOrNull(node, field);
        if (text == null) {
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Missing UUID field " + field + " in user-service address response");
        }
        try {
            return UUID.fromString(text);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Malformed UUID field " + field + " in user-service address response");
        }
    }

    private static Long longOrNull(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull() || !value.canConvertToLong()) {
            return null;
        }
        return value.asLong();
    }

    private static BigDecimal decimalOrNull(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull() || !value.isNumber()) {
            return null;
        }
        return value.decimalValue();
    }

    private static Boolean boolOrNull(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull() || !value.isBoolean()) {
            return null;
        }
        return value.asBoolean();
    }

    private static Instant instantOrNull(JsonNode node, String field) {
        String text = textOrNull(node, field);
        if (text == null) {
            return null;
        }
        try {
            return Instant.parse(text);
        } catch (Exception ex) {
            return null;
        }
    }
}
