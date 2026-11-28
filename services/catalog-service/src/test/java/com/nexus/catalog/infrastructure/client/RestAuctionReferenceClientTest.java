package com.nexus.catalog.infrastructure.client;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.catalog.application.port.AuctionReferencePort;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class RestAuctionReferenceClientTest {

    private HttpServer server;
    private String baseUrl;
    private final String expectedToken = "secret-internal-token";
    private final AtomicInteger statusCode = new AtomicInteger(200);
    private final AtomicReference<String> responseBody = new AtomicReference<>("{}");
    private final AtomicReference<String> lastPath = new AtomicReference<>();
    private final AtomicReference<String> lastToken = new AtomicReference<>();

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        baseUrl = "http://localhost:" + server.getAddress().getPort();
        server.createContext("/api/v1/internal/auctions/references/check", exchange -> {
            lastPath.set(exchange.getRequestURI().toString());
            lastToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
            byte[] bytes = responseBody.get().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(statusCode.get(), bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("checkProductReferences parses response and sends X-Internal-Token")
    void checkProductReferences_parsesResponse() {
        UUID productId = UUID.randomUUID();
        statusCode.set(200);
        responseBody.set("""
                {
                  "productId": "%s",
                  "hasAnyAuction": true,
                  "hasOpenAuction": false,
                  "totalAuctionCount": 2,
                  "openAuctionCount": 0
                }
                """.formatted(productId));

        RestAuctionReferenceClient client = new RestAuctionReferenceClient(baseUrl, expectedToken);
        AuctionReferencePort.AuctionReferenceStatus result = client.checkProductReferences(productId);

        assertTrue(result.hasAnyAuction());
        assertFalse(result.hasOpenAuction());
        assertEquals(2L, result.totalAuctionCount());
        assertEquals(0L, result.openAuctionCount());
        assertEquals(expectedToken, lastToken.get());
        assertTrue(lastPath.get().contains("productId=" + productId));
    }

    @Test
    @DisplayName("checkSkuReferences sends skuId and parses zero counts cleanly")
    void checkSkuReferences_noAuctions() {
        UUID skuId = UUID.randomUUID();
        statusCode.set(200);
        responseBody.set("""
                {
                  "skuId": "%s",
                  "hasAnyAuction": false,
                  "hasOpenAuction": false,
                  "totalAuctionCount": 0,
                  "openAuctionCount": 0
                }
                """.formatted(skuId));

        RestAuctionReferenceClient client = new RestAuctionReferenceClient(baseUrl, expectedToken);
        AuctionReferencePort.AuctionReferenceStatus result = client.checkSkuReferences(skuId);

        assertFalse(result.hasAnyAuction());
        assertFalse(result.hasOpenAuction());
        assertEquals(0L, result.totalAuctionCount());
        assertTrue(lastPath.get().contains("skuId=" + skuId));
    }

    @Test
    @DisplayName("checkProductReferences fails closed with 503 when auction-service returns 500 or is unreachable")
    void checkProductReferences_failsClosedOnError() {
        statusCode.set(500);
        responseBody.set("{\"error\":\"internal error\"}");

        RestAuctionReferenceClient client = new RestAuctionReferenceClient(baseUrl, expectedToken);
        BusinessException ex500 = assertThrows(BusinessException.class,
                () -> client.checkProductReferences(UUID.randomUUID()));
        assertEquals(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE, ex500.getErrorCode());

        RestAuctionReferenceClient unreachable = new RestAuctionReferenceClient("http://localhost:1", expectedToken);
        BusinessException exDown = assertThrows(BusinessException.class,
                () -> unreachable.checkSkuReferences(UUID.randomUUID()));
        assertEquals(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE, exDown.getErrorCode());
    }
}
