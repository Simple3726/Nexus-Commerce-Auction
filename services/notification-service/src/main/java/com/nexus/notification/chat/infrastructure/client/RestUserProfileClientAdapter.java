package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * REST adapter querying user-service public profile API to verify user existence
 * and extract server-derived display metadata and systemRole outside DB transactions.
 */
@Component
public class RestUserProfileClientAdapter implements UserProfileClientPort {

    private static final Logger log = LoggerFactory.getLogger(RestUserProfileClientAdapter.class);

    private final RestClient restClient;

    @Autowired
    public RestUserProfileClientAdapter(
            @Value("${nexus.services.user.url:http://localhost:8081}") String userServiceUrl,
            @Value("${nexus.chat.client.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.chat.client.read-timeout-ms:3000}") int readTimeoutMs
    ) {
        this.restClient = ChatRestClientFactory.buildRestClient(userServiceUrl, connectTimeoutMs, readTimeoutMs);
    }

    RestUserProfileClientAdapter(RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public Optional<UserProfileSnapshot> getUserProfile(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        try {
            JsonNode body = restClient.get()
                    .uri("/api/v1/users/{id}/public-profile", userId)
                    .retrieve()
                    .body(JsonNode.class);

            JsonNode data = ChatRestClientFactory.unwrapDataNode(body, "user-service");
            UUID returnedId = ChatRestClientFactory.parseRequiredUuid(data, "user-service", "id", "userId", "user_id");
            if (!userId.equals(returnedId)) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Hồ sơ người dùng trả về không khớp định danh yêu cầu");
            }

            String fullName = ChatRestClientFactory.readText(data, "full_name", "fullName");
            String storeName = ChatRestClientFactory.readText(data, "store_name", "storeName");
            String alias = ChatRestClientFactory.readText(data, "alias");
            String avatarUrl = ChatRestClientFactory.readText(data, "avatar_url", "avatarUrl");
            String systemRole = ChatRestClientFactory.readText(data, "role");
            if (systemRole == null) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Thiếu vai trò hệ thống trong hồ sơ người dùng");
            }
            String accountStatus = ChatRestClientFactory.readText(data, "status");
            Boolean accountActive = data.has("active") && !data.get("active").isNull()
                    ? data.get("active").asBoolean()
                    : null;

            String displayName = firstNonBlank(fullName, alias, storeName, userId.toString());
            return Optional.of(new UserProfileSnapshot(
                    returnedId,
                    displayName,
                    storeName,
                    avatarUrl,
                    systemRole.toUpperCase(),
                    accountStatus != null ? accountStatus.toUpperCase() : null,
                    accountActive
            ));
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode() == HttpStatus.NOT_FOUND) {
                return Optional.empty();
            }
            log.warn("user-service returned HTTP {} for user profile {}", ex.getStatusCode().value(), userId);
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to query user profile {} from user-service: {}", userId, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }

    private String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (candidate != null && !candidate.isBlank()) {
                return candidate.trim();
            }
        }
        return null;
    }
}
