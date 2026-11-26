package com.nexus.auction.infrastructure.external.user;

import com.nexus.auction.application.port.out.SellerProfilePort;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class RestSellerProfileAdapter implements SellerProfilePort {

    private static final Logger log = LoggerFactory.getLogger(RestSellerProfileAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";
    private static final long CACHE_TTL_MILLIS = 60_000L;
    private static final int MAX_BATCH_SIZE = 100;

    private record CachedSellerName(String sellerName, long expiresAtMillis) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    private final RestClient restClient;
    private final String internalToken;
    private final ConcurrentHashMap<UUID, CachedSellerName> sellerNameCache = new ConcurrentHashMap<>();

    @Autowired
    public RestSellerProfileAdapter(
            @Value("${nexus.services.user.url:${nexus.user.base-url:${USER_SERVICE_URL:http://localhost:8081}}}") String userBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Autowired(required = false) Environment environment
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(2));
        requestFactory.setReadTimeout(Duration.ofSeconds(2));

        this.restClient = RestClient.builder()
                .baseUrl(userBaseUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalToken = internalToken;

        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv && (internalToken == null || internalToken.isBlank() || DEFAULT_TOKEN.equals(internalToken))) {
                throw new IllegalStateException(
                        "Production/Staging environment requires a custom, securely configured 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN). Using default or empty token is strictly forbidden (fail-closed startup)."
                );
            }
        }
    }

    public RestSellerProfileAdapter(String userBaseUrl, String internalToken) {
        this(userBaseUrl, internalToken, null);
    }

    public RestSellerProfileAdapter(String userBaseUrl) {
        this(userBaseUrl, DEFAULT_TOKEN, null);
    }

    @Override
    public Map<UUID, String> getSellerNamesByIds(Collection<UUID> sellerIds) {
        if (sellerIds == null || sellerIds.isEmpty()) {
            return Map.of();
        }

        List<UUID> distinctIds = sellerIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (distinctIds.isEmpty()) {
            return Map.of();
        }

        long now = System.currentTimeMillis();
        Map<UUID, String> result = new LinkedHashMap<>();
        List<UUID> missingIds = new ArrayList<>();

        for (UUID sellerId : distinctIds) {
            CachedSellerName cached = sellerNameCache.get(sellerId);
            if (cached != null && !cached.isExpired(now)) {
                if (cached.sellerName() != null) {
                    result.put(sellerId, cached.sellerName());
                }
            } else {
                if (cached != null) {
                    sellerNameCache.remove(sellerId, cached);
                }
                missingIds.add(sellerId);
            }
        }

        if (missingIds.isEmpty()) {
            return result;
        }

        for (int start = 0; start < missingIds.size(); start += MAX_BATCH_SIZE) {
            List<UUID> chunk = missingIds.subList(start, Math.min(start + MAX_BATCH_SIZE, missingIds.size()));
            fetchSellerBatchChunk(chunk, result);
        }

        return result;
    }

    private void fetchSellerBatchChunk(List<UUID> chunk, Map<UUID, String> result) {
        String joinedIds = chunk.stream().map(UUID::toString).collect(Collectors.joining(","));
        try {
            Map<String, Object> body = restClient.get()
                    .uri("/api/v1/internal/users/sellers/batch?sellerIds={sellerIds}", joinedIds)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (body == null) {
                return;
            }

            Object dataObj = body.get("data");
            if (!(dataObj instanceof List<?> items)) {
                return;
            }

            long expiresAt = System.currentTimeMillis() + CACHE_TTL_MILLIS;
            for (Object rawItem : items) {
                if (!(rawItem instanceof Map<?, ?> item)) {
                    continue;
                }
                UUID sellerId = parseUuid(item.get("sellerId") != null ? item.get("sellerId") : item.get("seller_id"));
                if (sellerId == null) {
                    continue;
                }
                String displayName = firstNonBlank(
                        item.get("storeName"),
                        item.get("store_name"),
                        item.get("sellerName"),
                        item.get("seller_name"),
                        item.get("fullName"),
                        item.get("full_name")
                );
                if (displayName != null) {
                    sellerNameCache.put(sellerId, new CachedSellerName(displayName, expiresAt));
                    result.put(sellerId, displayName);
                }
            }
        } catch (Exception ex) {
            log.warn("User service batch seller lookup failed for {} sellerIds (returning cached/empty fallback): {}",
                    chunk.size(), ex.getMessage());
        }
    }

    private static UUID parseUuid(Object raw) {
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw.toString().trim());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static String firstNonBlank(Object... candidates) {
        if (candidates == null) {
            return null;
        }
        for (Object candidate : candidates) {
            if (candidate == null) {
                continue;
            }
            String s = candidate.toString().trim();
            if (!s.isBlank()) {
                return s;
            }
        }
        return null;
    }
}
