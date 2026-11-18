package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.infrastructure.security.InternalTokenAuthenticationFilter;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Internal-authenticated HTTP client checking live User Service ADMIN eligibility
 * via GET /api/v1/internal/users/{userId}/authorization with X-Internal-Token.
 * Zero caching; fail-closed on malformed payloads, token rejections, timeouts, or 5xx.
 */
@Component
public class RestUserAuthorizationClientAdapter implements UserAuthorizationClientPort {

    private static final Logger log = LoggerFactory.getLogger(RestUserAuthorizationClientAdapter.class);

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public RestUserAuthorizationClientAdapter(
            @Value("${nexus.services.user.url:http://localhost:8081}") String userServiceUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.chat.client.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.chat.client.read-timeout-ms:3000}") int readTimeoutMs,
            @Autowired(required = false) Environment environment
    ) {
        this.restClient = ChatRestClientFactory.buildRestClient(userServiceUrl, connectTimeoutMs, readTimeoutMs);
        this.internalToken = internalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, internalToken);
    }

    RestUserAuthorizationClientAdapter(RestClient restClient, String internalToken) {
        this.restClient = restClient;
        this.internalToken = internalToken;
    }

    @Override
    public Optional<UserAuthorizationSnapshot> getUserAuthorization(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        if (internalToken == null || internalToken.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Thiếu cấu hình xác thực nội bộ user-service");
        }

        try {
            JsonNode body = restClient.get()
                    .uri("/api/v1/internal/users/{userId}/authorization", userId)
                    .header(InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            return Optional.of(parseAndValidateSnapshot(userId, body));
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            int statusCode = ex.getStatusCode().value();
            if (statusCode == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            if (statusCode == HttpStatus.UNAUTHORIZED.value() || statusCode == HttpStatus.FORBIDDEN.value()) {
                log.warn("user-service rejected internal authentication (HTTP {}) when authorizing user {}",
                        statusCode, userId);
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Không thể xác thực dịch vụ người dùng nội bộ");
            }
            log.warn("user-service returned HTTP {} for internal authorization lookup {}", statusCode, userId);
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to query user-service internal authorization {}: {}", userId, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }

    private UserAuthorizationSnapshot parseAndValidateSnapshot(UUID requestedUserId, JsonNode body) {
        JsonNode data = ChatRestClientFactory.unwrapDataNode(body, "user-service");
        if (!data.isObject()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }

        UUID returnedUserId = ChatRestClientFactory.parseRequiredUuid(data, "user-service", "userId");
        if (!requestedUserId.equals(returnedUserId)) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Định danh authorization trả về không khớp yêu cầu");
        }

        String role = readRequiredUpperText(data, "role");
        if (!UserAuthorizationSnapshot.KNOWN_ROLES.contains(role)) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Vai trò người dùng không xác định từ user-service");
        }

        String status = readRequiredUpperText(data, "status");
        if (!UserAuthorizationSnapshot.KNOWN_STATUSES.contains(status)) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Trạng thái tài khoản không xác định từ user-service");
        }

        boolean active = readRequiredBoolean(data, "active");
        boolean deleted = readRequiredBoolean(data, "deleted");
        boolean eligibleAdmin = readRequiredBoolean(data, "eligibleAdmin");

        JsonNode permsNode = data.get("permissions");
        if (permsNode == null || !permsNode.isArray()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Dữ liệu permissions từ user-service không hợp lệ");
        }
        List<String> permissions = new ArrayList<>();
        for (JsonNode entry : permsNode) {
            if (!entry.isTextual() || entry.asText().isBlank()) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Phần tử permission từ user-service không hợp lệ");
            }
            permissions.add(entry.asText().trim().toUpperCase());
        }

        Instant evaluatedAt = null;
        if (data.hasNonNull("evaluatedAt") && data.get("evaluatedAt").isTextual()) {
            try {
                evaluatedAt = Instant.parse(data.get("evaluatedAt").asText().trim());
            } catch (Exception ex) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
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

    private String readRequiredUpperText(JsonNode data, String field) {
        String raw = ChatRestClientFactory.readText(data, field);
        if (raw == null) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
        return raw.toUpperCase();
    }

    private boolean readRequiredBoolean(JsonNode data, String field) {
        JsonNode node = data.get(field);
        if (node == null || !node.isBoolean()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
        return node.asBoolean();
    }
}
