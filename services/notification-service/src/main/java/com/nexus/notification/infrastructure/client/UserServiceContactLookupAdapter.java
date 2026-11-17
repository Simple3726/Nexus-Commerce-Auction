package com.nexus.notification.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.application.port.UserContactLookupPort;
import com.nexus.notification.domain.model.UserContact;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class UserServiceContactLookupAdapter implements UserContactLookupPort {

    private static final Logger log = LoggerFactory.getLogger(UserServiceContactLookupAdapter.class);

    private final RestClient restClient;
    private final String internalToken;

    public UserServiceContactLookupAdapter(
            @Value("${nexus.services.user.url:http://localhost:8081}") String userServiceUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken
    ) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.restClient = RestClient.builder()
                .baseUrl(userServiceUrl)
                .requestFactory(factory)
                .build();
        this.internalToken = internalToken;
    }

    @Override
    public Optional<UserContact> lookup(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        try {
            JsonNode body = restClient.get()
                    .uri("/api/v1/internal/users/{userId}/contact", userId)
                    .header("X-Internal-Token", internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            if (body == null) {
                return Optional.empty();
            }
            JsonNode data = body.has("data") ? body.get("data") : body;
            String email = data.path("email").asText("").trim();
            if (email.isBlank()) {
                return Optional.empty();
            }
            String fullName = data.path("fullName").asText("").trim();
            return Optional.of(UserContact.builder()
                    .userId(userId)
                    .email(email)
                    .fullName(fullName)
                    .locale("vi")
                    .emailStatus("VALID")
                    .updatedAt(Instant.now())
                    .build());
        } catch (Exception ex) {
            log.debug("Could not lookup user contact for [{}] from user-service: {}", userId, ex.getMessage());
            return Optional.empty();
        }
    }
}
