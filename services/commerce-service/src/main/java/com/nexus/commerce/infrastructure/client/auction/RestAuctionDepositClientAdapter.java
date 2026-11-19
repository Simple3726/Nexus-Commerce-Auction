package com.nexus.commerce.infrastructure.client.auction;

import com.nexus.commerce.application.port.out.AuctionDepositClientPort;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * REST adapter querying auction-service internal deposit lookup endpoint so commerce-service
 * can offset the buyer's 10% held deposit when settling won auction orders via Wallet or VNPay.
 */
@Component
@Slf4j
public class RestAuctionDepositClientAdapter implements AuctionDepositClientPort {

    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    private final RestClient auctionRestClient;
    private final String internalToken;

    @Autowired
    public RestAuctionDepositClientAdapter(
            @Value("${nexus.services.auction.url:http://localhost:8084}") String auctionBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(3));
        requestFactory.setReadTimeout(Duration.ofSeconds(3));

        this.auctionRestClient = RestClient.builder()
                .baseUrl(auctionBaseUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalToken = internalToken;
    }

    public RestAuctionDepositClientAdapter(RestClient auctionRestClient, String internalToken) {
        this.auctionRestClient = auctionRestClient;
        this.internalToken = internalToken;
    }

    @Override
    public BigDecimal getHeldDepositAmount(UUID auctionId, UUID buyerId) {
        if (auctionId == null || buyerId == null) {
            return BigDecimal.ZERO;
        }
        try {
            Map<String, Object> body = auctionRestClient.get()
                    .uri("/api/v1/internal/auctions/{auctionId}/deposits/{bidderId}", auctionId, buyerId)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (body != null && "HELD".equalsIgnoreCase(String.valueOf(body.get("status")))) {
                Object rawAmount = body.get("amount");
                if (rawAmount != null) {
                    BigDecimal amount = new BigDecimal(rawAmount.toString().trim());
                    return amount.compareTo(BigDecimal.ZERO) > 0 ? amount : BigDecimal.ZERO;
                }
            }
            return BigDecimal.ZERO;
        } catch (Exception ex) {
            log.warn("Could not lookup auction deposit for auctionId={} buyerId={}: {}", auctionId, buyerId, ex.getMessage());
            return BigDecimal.ZERO;
        }
    }
}
