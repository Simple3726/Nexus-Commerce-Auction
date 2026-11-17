package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.math.BigDecimal;
import java.time.Instant;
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
 * REST adapter fetching server-verified Auction snapshots from auction-service.
 * Blocks DRAFT and RESTRICTED (private/hidden) auctions from being exposed in chat snapshots.
 */
@Component
public class RestAuctionSnapshotClientAdapter {

    private static final Logger log = LoggerFactory.getLogger(RestAuctionSnapshotClientAdapter.class);

    private final RestClient restClient;

    @Autowired
    public RestAuctionSnapshotClientAdapter(
            @Value("${nexus.services.auction.url:http://localhost:8084}") String auctionServiceUrl,
            @Value("${nexus.chat.client.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.chat.client.read-timeout-ms:3000}") int readTimeoutMs
    ) {
        this.restClient = ChatRestClientFactory.buildRestClient(auctionServiceUrl, connectTimeoutMs, readTimeoutMs);
    }

    RestAuctionSnapshotClientAdapter(RestClient restClient) {
        this.restClient = restClient;
    }

    public AuctionSnapshot fetchAuctionSnapshot(UUID auctionId) {
        if (auctionId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
        }

        try {
            JsonNode body = restClient.get()
                    .uri("/api/v1/auctions/{id}", auctionId)
                    .retrieve()
                    .body(JsonNode.class);

            JsonNode data = ChatRestClientFactory.unwrapDataNode(body, "auction-service");
            UUID returnedId = ChatRestClientFactory.parseRequiredUuid(data, "auction-service", "id", "auction_id", "auctionId");
            UUID sellerId = ChatRestClientFactory.parseRequiredUuid(data, "auction-service", "seller_id", "sellerId");
            String title = ChatRestClientFactory.readText(data, "product_name", "productName", "title");
            String status = ChatRestClientFactory.readText(data, "status");
            String visibility = ChatRestClientFactory.readText(data, "visibility");

            if (!auctionId.equals(returnedId) || title == null || status == null) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            if ("RESTRICTED".equalsIgnoreCase(visibility) || "DRAFT".equalsIgnoreCase(status)) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }

            UUID productId = ChatRestClientFactory.parseOptionalUuid(data, "product_id", "productId");
            UUID skuId = ChatRestClientFactory.parseOptionalUuid(data, "sku_id", "skuId");
            String imageUrl = ChatRestClientFactory.readText(data, "image_url", "imageUrl");
            BigDecimal currentPrice = ChatRestClientFactory.readDecimal(data, "current_price", "currentPrice");
            BigDecimal startingPrice = ChatRestClientFactory.readDecimal(data, "starting_price", "startingPrice");
            BigDecimal buyNowPrice = ChatRestClientFactory.readDecimal(data, "buy_now_price", "buyNowPrice");
            Instant startTime = ChatRestClientFactory.readInstant(data, "start_time", "startTime");
            Instant endTime = ChatRestClientFactory.readInstant(data, "end_time", "endTime");

            return new AuctionSnapshot(
                    returnedId,
                    productId,
                    skuId,
                    sellerId,
                    title,
                    imageUrl,
                    currentPrice,
                    startingPrice,
                    buyNowPrice,
                    status.toUpperCase(),
                    visibility != null ? visibility.toUpperCase() : "PUBLIC",
                    startTime,
                    endTime
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode() == HttpStatus.NOT_FOUND) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            log.warn("auction-service returned HTTP {} for auction {}", ex.getStatusCode().value(), auctionId);
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to fetch auction snapshot for {}: {}", auctionId, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }
}
