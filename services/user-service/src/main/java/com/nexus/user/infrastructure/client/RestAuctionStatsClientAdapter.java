package com.nexus.user.infrastructure.client;

import com.nexus.user.application.port.AuctionStatsClientPort;
import com.nexus.user.application.port.AdminAuctionReferencePort;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
public class RestAuctionStatsClientAdapter implements AuctionStatsClientPort, AdminAuctionReferencePort {

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public RestAuctionStatsClientAdapter(
            @Value("${nexus.services.auction.url:http://localhost:8084}") String auctionServiceUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout((int) Duration.ofMillis(1500).toMillis());
        requestFactory.setReadTimeout((int) Duration.ofMillis(2500).toMillis());
        this.restClient = RestClient.builder()
                .baseUrl(auctionServiceUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalToken = internalToken;
    }

    RestAuctionStatsClientAdapter(RestClient restClient, String internalToken) {
        this.restClient = restClient;
        this.internalToken = internalToken;
    }

    @Override
    public boolean exists(UUID auctionId, String accessToken) {
        try {
            restClient.get()
                    .uri("/api/v1/admin/auctions/{id}", auctionId)
                    .headers(headers -> headers.setBearerAuth(accessToken))
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (HttpClientErrorException.NotFound ex) {
            return false;
        }
    }

    @Override
    public Optional<UserAuctionStatsSnapshot> getUserAuctionStats(UUID userId) {
        if (userId == null) {
            return Optional.empty();
        }
        try {
            Map<String, Object> body = restClient.get()
                    .uri("/api/v1/internal/users/{userId}/auction-stats", userId)
                    .header("X-Internal-Token", internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (body == null) {
                return Optional.empty();
            }

            int auctionsWon = toNonNegativeInt(body.get("auctionsWon"));
            int totalJoined = toNonNegativeInt(body.get("totalAuctionsJoined"));
            return Optional.of(new UserAuctionStatsSnapshot(userId, auctionsWon, totalJoined, true));
        } catch (Exception ex) {
            log.warn("Failed to fetch live auction stats from auction-service for userId={}: {}",
                    userId, ex.getMessage());
            return Optional.empty();
        }
    }

    private static int toNonNegativeInt(Object raw) {
        if (raw instanceof Number n) {
            return Math.max(0, n.intValue());
        }
        if (raw instanceof String s && !s.isBlank()) {
            try {
                return Math.max(0, Integer.parseInt(s.trim()));
            } catch (NumberFormatException ignored) {
                return 0;
            }
        }
        return 0;
    }
}
