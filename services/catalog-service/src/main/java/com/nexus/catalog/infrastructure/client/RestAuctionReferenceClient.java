package com.nexus.catalog.infrastructure.client;

import com.nexus.catalog.application.port.AuctionReferencePort;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Service
@Slf4j
public class RestAuctionReferenceClient implements AuctionReferencePort {

    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public RestAuctionReferenceClient(
            @Value("${nexus.services.auction.url:${AUCTION_SERVICE_URL:http://localhost:8084}}") String auctionBaseUrl,
            @Value("${nexus.services.auction.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.services.auction.read-timeout-ms:3000}") int readTimeoutMs,
            @Value("${nexus.internal.token:${INTERNAL_API_TOKEN:nexus-internal-secret-token}}") String internalToken
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.max(500, connectTimeoutMs)));
        requestFactory.setReadTimeout(Duration.ofMillis(Math.max(500, readTimeoutMs)));
        this.restClient = RestClient.builder()
                .baseUrl(auctionBaseUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalToken = internalToken;
    }

    public RestAuctionReferenceClient(String auctionBaseUrl, String internalToken) {
        this(auctionBaseUrl, 2000, 3000, internalToken);
    }

    @Override
    public AuctionReferenceStatus checkProductReferences(UUID productId) {
        if (productId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "productId is required");
        }
        return executeCheck("/api/v1/internal/auctions/references/check?productId={id}", productId);
    }

    @Override
    public AuctionReferenceStatus checkSkuReferences(UUID skuId) {
        if (skuId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "skuId is required");
        }
        return executeCheck("/api/v1/internal/auctions/references/check?skuId={id}", skuId);
    }

    private AuctionReferenceStatus executeCheck(String uriTemplate, UUID id) {
        try {
            Map<String, Object> body = restClient.get()
                    .uri(uriTemplate, id)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (body == null) {
                throw new BusinessException(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE,
                        "Empty response from auction-service while verifying references");
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> data = body.containsKey("data") && body.get("data") instanceof Map<?, ?>
                    ? (Map<String, Object>) body.get("data")
                    : body;

            boolean hasAnyAuction = toBoolean(data.get("hasAnyAuction"));
            boolean hasOpenAuction = toBoolean(data.get("hasOpenAuction"));
            long totalAuctionCount = toLong(data.get("totalAuctionCount"));
            long openAuctionCount = toLong(data.get("openAuctionCount"));
            if (totalAuctionCount > 0 && !hasAnyAuction) {
                hasAnyAuction = true;
            }
            if (openAuctionCount > 0 && !hasOpenAuction) {
                hasOpenAuction = true;
            }

            return new AuctionReferenceStatus(hasAnyAuction, hasOpenAuction, totalAuctionCount, openAuctionCount);
        } catch (BusinessException ex) {
            throw ex;
        } catch (HttpStatusCodeException ex) {
            log.warn("Auction integrity check HTTP {} for id={}: {}",
                    ex.getStatusCode().value(), id, ex.getResponseBodyAsString());
            throw new BusinessException(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE,
                    "Unable to verify auction references (HTTP " + ex.getStatusCode().value() + ")");
        } catch (RestClientException ex) {
            log.warn("Auction service unavailable while verifying references for id={}: {}", id, ex.getMessage());
            throw new BusinessException(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE,
                    "Auction service unavailable while verifying product/SKU references");
        }
    }

    private static boolean toBoolean(Object raw) {
        if (raw instanceof Boolean b) {
            return b;
        }
        return raw != null && Boolean.parseBoolean(raw.toString().trim());
    }

    private static long toLong(Object raw) {
        if (raw instanceof Number n) {
            return Math.max(0L, n.longValue());
        }
        if (raw == null) {
            return 0L;
        }
        try {
            return Math.max(0L, Long.parseLong(raw.toString().trim()));
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }
}
