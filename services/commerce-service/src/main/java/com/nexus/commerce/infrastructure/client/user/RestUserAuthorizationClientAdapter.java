package com.nexus.commerce.infrastructure.client.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.commerce.application.port.out.UserAuthorizationClientPort;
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

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Internal-authenticated HTTP client verifying caller/target authorization live against user-service.
 * Fail-closed on any missing/malformed/unknown field, token rejection, timeout, or 5xx error.
 */
@Component
@Slf4j
public class RestUserAuthorizationClientAdapter implements UserAuthorizationClientPort {

    private final RestClient userRestClient;
    private final String internalToken;

    @Autowired
    public RestUserAuthorizationClientAdapter(
            @Qualifier("userRestClient") RestClient userRestClient,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Autowired(required = false) Environment environment
    ) {
        this.userRestClient = userRestClient;
        this.internalToken = internalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, internalToken);
    }

    public RestUserAuthorizationClientAdapter(RestClient userRestClient, String internalToken) {
        this(userRestClient, internalToken, null);
    }

    @Override
    public Optional<UserAuthorizationSnapshot> getUserAuthorization(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        if (internalToken == null || internalToken.isBlank()) {
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                    "Missing internal authentication configuration for user-service");
        }

        try {
            JsonNode body = userRestClient.get()
                    .uri("/api/v1/internal/users/{userId}/authorization", userId)
                    .header(InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            return Optional.of(parseAndValidateSnapshot(userId, body));
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            int code = ex.getStatusCode().value();
            if (code == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            if (code == HttpStatus.UNAUTHORIZED.value() || code == HttpStatus.FORBIDDEN.value()) {
                log.warn("user-service rejected internal authentication (HTTP {}) during authorization lookup for userId={}",
                        code, userId);
                throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                        "Internal authentication rejected by user-service");
            }
            log.warn("user-service returned HTTP {} for internal authorization lookup userId={}", code, userId);
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to reach user-service for internal authorization lookup userId={}: {}",
                    userId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);
        }
    }

    private UserAuthorizationSnapshot parseAndValidateSnapshot(UUID requestedUserId, JsonNode body) {
        if (body == null || !body.isObject()) {
            throw failMalformed("Empty or non-object response from user-service");
        }
        JsonNode successNode = body.get("success");
        if (successNode != null && !successNode.asBoolean(false)) {
            throw failMalformed("Unsuccessful response envelope from user-service");
        }
        JsonNode data = body.has("data") ? body.get("data") : body;
        if (data == null || !data.isObject()) {
            throw failMalformed("Missing authorization data payload from user-service");
        }

        UUID returnedUserId = parseRequiredUuid(data, "userId");
        if (!requestedUserId.equals(returnedUserId)) {
            throw failMalformed("Returned userId does not match requested userId");
        }

        String role = readRequiredUpperText(data, "role");
        if (!UserAuthorizationSnapshot.KNOWN_ROLES.contains(role)) {
            throw failMalformed("Unknown role in authorization response: " + role);
        }

        String status = readRequiredUpperText(data, "status");
        if (!UserAuthorizationSnapshot.KNOWN_STATUSES.contains(status)) {
            throw failMalformed("Unknown account status in authorization response: " + status);
        }

        boolean active = readRequiredBoolean(data, "active");
        boolean deleted = readRequiredBoolean(data, "deleted");
        boolean eligibleAdmin = readRequiredBoolean(data, "eligibleAdmin");

        JsonNode permsNode = data.get("permissions");
        if (permsNode == null || !permsNode.isArray()) {
            throw failMalformed("Missing or non-array permissions in authorization response");
        }
        List<String> permissions = new ArrayList<>();
        for (JsonNode item : permsNode) {
            if (!item.isTextual() || item.asText().isBlank()) {
                throw failMalformed("Malformed permission entry in authorization response");
            }
            permissions.add(item.asText().trim().toUpperCase());
        }

        Instant evaluatedAt = null;
        if (data.hasNonNull("evaluatedAt") && data.get("evaluatedAt").isTextual()) {
            try {
                evaluatedAt = Instant.parse(data.get("evaluatedAt").asText().trim());
            } catch (Exception ex) {
                throw failMalformed("Malformed evaluatedAt timestamp in authorization response");
            }
        }

        return new UserAuthorizationSnapshot(
                returnedUserId,
                role,
                status,
                active,
                deleted,
                eligibleAdmin,
                permissions,
                evaluatedAt
        );
    }

    private UUID parseRequiredUuid(JsonNode data, String field) {
        JsonNode node = data.get(field);
        if (node == null || !node.isTextual() || node.asText().isBlank()) {
            throw failMalformed("Missing or invalid UUID field: " + field);
        }
        try {
            return UUID.fromString(node.asText().trim());
        } catch (IllegalArgumentException ex) {
            throw failMalformed("Malformed UUID field " + field);
        }
    }

    private String readRequiredUpperText(JsonNode data, String field) {
        JsonNode node = data.get(field);
        if (node == null || !node.isTextual() || node.asText().isBlank()) {
            throw failMalformed("Missing required field: " + field);
        }
        return node.asText().trim().toUpperCase();
    }

    private boolean readRequiredBoolean(JsonNode data, String field) {
        JsonNode node = data.get(field);
        if (node == null || !node.isBoolean()) {
            throw failMalformed("Missing or non-boolean field: " + field);
        }
        return node.asBoolean();
    }

    private BusinessException failMalformed(String reason) {
        log.warn("Fail-closed on user-service authorization response: {}", reason);
        return new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                "Invalid authorization response from user-service");
    }
}
