package com.nexus.commerce.infrastructure.client.notification;

import com.nexus.commerce.infrastructure.security.InternalTokenAuthenticationFilter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Map;

/**
 * Best-effort non-transactional notification-service revocation sync hook invoked strictly
 * AFTER Commerce dispute assignment DB transactions commit. Failures never roll back Commerce.
 */
@Component
@Slf4j
public class NotificationChatSyncClient {

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public NotificationChatSyncClient(
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.chat.sync.connect-timeout-ms:1500}") int connectTimeoutMs,
            @Value("${nexus.chat.sync.read-timeout-ms:2000}") int readTimeoutMs
    ) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(Math.max(100, connectTimeoutMs)));
        factory.setReadTimeout(Duration.ofMillis(Math.max(100, readTimeoutMs)));
        this.restClient = RestClient.builder()
                .baseUrl(notificationBaseUrl)
                .requestFactory(factory)
                .build();
        this.internalToken = internalToken;
    }

    public NotificationChatSyncClient(RestClient restClient, String internalToken) {
        this.restClient = restClient;
        this.internalToken = internalToken;
    }

    public void notifyDisputeAssignmentsChanged(String disputeIdentifier) {
        if (disputeIdentifier == null || disputeIdentifier.isBlank()
                || internalToken == null || internalToken.isBlank()) {
            return;
        }
        try {
            restClient.post()
                    .uri("/api/v1/internal/chat/disputes/{identifier}/assignments/sync", disputeIdentifier.trim())
                    .header(InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of())
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ex) {
            log.warn("Best-effort chat dispute assignment sync failed for identifier={} (non-fatal): {}",
                    disputeIdentifier, ex.getMessage());
        }
    }
}
