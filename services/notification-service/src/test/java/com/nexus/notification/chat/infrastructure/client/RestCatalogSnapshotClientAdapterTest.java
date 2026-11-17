package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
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

class RestCatalogSnapshotClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestCatalogSnapshotClientAdapter adapter;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://catalog-service.local");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestCatalogSnapshotClientAdapter(builder.build());
    }

    @Test
    void fetchProductSnapshot_withActiveVariant_shouldBuildServerAuthoritativeSnapshot() {
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID attrId = UUID.randomUUID();

        String productJson = """
                {
                  "success": true,
                  "data": {
                    "id": "%s",
                    "sellerId": "%s",
                    "name": "Sony WH-1000XM5",
                    "displayPrice": 8490000,
                    "currency": "VND",
                    "status": "ACTIVE",
                    "images": [
                      {"imageUrl": "https://cdn.nexus.local/secondary.jpg", "isPrimary": false},
                      {"imageUrl": "https://cdn.nexus.local/primary.jpg", "isPrimary": true}
                    ]
                  }
                }
                """.formatted(productId, sellerId);

        String variantsJson = """
                {
                  "success": true,
                  "data": [
                    {
                      "id": "%s",
                      "productId": "%s",
                      "sku": "SONY-XM5-BLK",
                      "variantName": "Midnight Black",
                      "price": 7990000,
                      "status": "ACTIVE",
                      "attributes": [{"attributeId": "%s", "value": "Black"}]
                    }
                  ]
                }
                """.formatted(variantId, productId, attrId);

        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId))
                .andRespond(withSuccess(productJson, MediaType.APPLICATION_JSON));
        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId + "/variants"))
                .andRespond(withSuccess(variantsJson, MediaType.APPLICATION_JSON));

        ProductSnapshot snapshot = adapter.fetchProductSnapshot(productId, variantId);
        assertThat(snapshot.productId()).isEqualTo(productId);
        assertThat(snapshot.variantId()).isEqualTo(variantId);
        assertThat(snapshot.sellerId()).isEqualTo(sellerId);
        assertThat(snapshot.title()).isEqualTo("Sony WH-1000XM5");
        assertThat(snapshot.imageUrl()).isEqualTo("https://cdn.nexus.local/primary.jpg");
        assertThat(snapshot.price()).isEqualByComparingTo(new BigDecimal("7990000"));
        assertThat(snapshot.variantSku()).isEqualTo("SONY-XM5-BLK");
        assertThat(snapshot.attributes()).hasSize(1);
        assertThat(snapshot.attributes().get(0).value()).isEqualTo("Black");

        AttachedItemSnapshot attached = snapshot.toAttachedItemSnapshot(objectMapper);
        assertThat(attached.itemType()).isEqualTo(ChatItemType.PRODUCT);
        assertThat(attached.itemId()).isEqualTo(productId);
        assertThat(attached.variantId()).isEqualTo(variantId);
        assertThat(attached.snapshotJson()).contains("7990000").contains(sellerId.toString());
        mockServer.verify();
    }

    @Test
    void fetchProductSnapshot_variantNotFoundOrMismatchedParent_shouldFailClosed() {
        UUID productId = UUID.randomUUID();
        UUID requestedVariantId = UUID.randomUUID();
        UUID otherProductId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        String productJson = """
                {
                  "success": true,
                  "data": {"id": "%s", "sellerId": "%s", "name": "Camera", "displayPrice": 5000000, "status": "ACTIVE", "images": []}
                }
                """.formatted(productId, sellerId);

        String variantsJson = """
                {
                  "success": true,
                  "data": [{"id": "%s", "productId": "%s", "sku": "SKU-1", "price": 5000000, "status": "ACTIVE"}]
                }
                """.formatted(requestedVariantId, otherProductId);

        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId))
                .andRespond(withSuccess(productJson, MediaType.APPLICATION_JSON));
        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId + "/variants"))
                .andRespond(withSuccess(variantsJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.fetchProductSnapshot(productId, requestedVariantId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
    }

    @Test
    void fetchProductSnapshot_hiddenDraftProductOr404_shouldRejectItem() {
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId))
                .andRespond(withSuccess("""
                        {"success":true,"data":{"id":"%s","sellerId":"%s","name":"Hidden Draft","status":"DRAFT"}}
                        """.formatted(productId, sellerId), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.fetchProductSnapshot(productId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);

        mockServer.reset();
        mockServer.expect(requestTo("http://catalog-service.local/api/v1/products/" + productId))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> adapter.fetchProductSnapshot(productId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
    }

    @Test
    void fetchProductSnapshot_downstreamTimeout_shouldThrowServiceUnavailable() throws IOException {
        try (ServerSocket hangingServer = new ServerSocket(0)) {
            Thread acceptThread = new Thread(() -> {
                try (Socket client = hangingServer.accept()) {
                    Thread.sleep(1500);
                } catch (Exception ignored) {
                }
            });
            acceptThread.setDaemon(true);
            acceptThread.start();

            RestCatalogSnapshotClientAdapter timeoutAdapter = new RestCatalogSnapshotClientAdapter(
                    "http://127.0.0.1:" + hangingServer.getLocalPort(), 150, 150);

            assertThatThrownBy(() -> timeoutAdapter.fetchProductSnapshot(UUID.randomUUID(), null))
                    .isInstanceOf(BusinessException.class)
                    .extracting(ex -> ((BusinessException) ex).getErrorCode())
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }
}
