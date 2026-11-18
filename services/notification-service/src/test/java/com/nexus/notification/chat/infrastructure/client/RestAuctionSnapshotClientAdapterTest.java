package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatItemType;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestAuctionSnapshotClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestAuctionSnapshotClientAdapter adapter;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://auction-service.local");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestAuctionSnapshotClientAdapter(builder.build());
    }

    @Test
    void fetchAuctionSnapshot_publicActiveSnakeCaseResponse_shouldMapSnapshot() {
        UUID auctionId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        String json = """
                {
                  "success": true,
                  "data": {
                    "id": "%s",
                    "product_id": "%s",
                    "sku_id": "%s",
                    "seller_id": "%s",
                    "product_name": "Rolex Submariner Vintage Lot",
                    "image_url": "https://cdn.nexus.local/rolex.jpg",
                    "starting_price": 120000000,
                    "current_price": 155000000,
                    "buy_now_price": 220000000,
                    "status": "ACTIVE",
                    "visibility": "PUBLIC",
                    "start_time": "2026-11-17T08:00:00Z",
                    "end_time": "2026-11-18T08:00:00Z"
                  }
                }
                """.formatted(auctionId, productId, skuId, sellerId);

        mockServer.expect(requestTo("http://auction-service.local/api/v1/auctions/" + auctionId))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        AuctionSnapshot snapshot = adapter.fetchAuctionSnapshot(auctionId);
        assertThat(snapshot.auctionId()).isEqualTo(auctionId);
        assertThat(snapshot.sellerId()).isEqualTo(sellerId);
        assertThat(snapshot.title()).isEqualTo("Rolex Submariner Vintage Lot");
        assertThat(snapshot.currentPrice()).isEqualByComparingTo(new BigDecimal("155000000"));
        assertThat(snapshot.status()).isEqualTo("ACTIVE");
        assertThat(snapshot.visibility()).isEqualTo("PUBLIC");

        AttachedItemSnapshot attached = snapshot.toAttachedItemSnapshot(objectMapper);
        assertThat(attached.itemType()).isEqualTo(ChatItemType.AUCTION);
        assertThat(attached.itemId()).isEqualTo(auctionId);
        assertThat(attached.variantId()).isEqualTo(skuId);
        assertThat(attached.snapshotJson()).contains("155000000").contains(sellerId.toString());
        mockServer.verify();
    }

    @Test
    void fetchAuctionSnapshot_restrictedOrDraftOrNotFound_shouldFailClosed() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        mockServer.expect(requestTo("http://auction-service.local/api/v1/auctions/" + auctionId))
                .andRespond(withSuccess("""
                        {"success":true,"data":{"id":"%s","seller_id":"%s","product_name":"Private Lot","status":"ACTIVE","visibility":"RESTRICTED"}}
                        """.formatted(auctionId, sellerId), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.fetchAuctionSnapshot(auctionId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);

        mockServer.reset();
        mockServer.expect(requestTo("http://auction-service.local/api/v1/auctions/" + auctionId))
                .andRespond(withSuccess("""
                        {"success":true,"data":{"id":"%s","seller_id":"%s","product_name":"Draft Lot","status":"DRAFT","visibility":"PUBLIC"}}
                        """.formatted(auctionId, sellerId), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.fetchAuctionSnapshot(auctionId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);

        mockServer.reset();
        mockServer.expect(requestTo("http://auction-service.local/api/v1/auctions/" + auctionId))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> adapter.fetchAuctionSnapshot(auctionId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
    }

    @Test
    void fetchAuctionSnapshot_invalidPayloadOrTimeout_shouldThrowServiceUnavailable() throws IOException {
        UUID auctionId = UUID.randomUUID();
        mockServer.expect(requestTo("http://auction-service.local/api/v1/auctions/" + auctionId))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY));

        assertThatThrownBy(() -> adapter.fetchAuctionSnapshot(auctionId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        try (ServerSocket hangingServer = new ServerSocket(0)) {
            Thread acceptThread = new Thread(() -> {
                try (Socket client = hangingServer.accept()) {
                    Thread.sleep(1500);
                } catch (Exception ignored) {
                }
            });
            acceptThread.setDaemon(true);
            acceptThread.start();

            RestAuctionSnapshotClientAdapter timeoutAdapter = new RestAuctionSnapshotClientAdapter(
                    "http://127.0.0.1:" + hangingServer.getLocalPort(), 150, 150);

            assertThatThrownBy(() -> timeoutAdapter.fetchAuctionSnapshot(UUID.randomUUID()))
                    .isInstanceOf(BusinessException.class)
                    .extracting(ex -> ((BusinessException) ex).getErrorCode())
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }
}
