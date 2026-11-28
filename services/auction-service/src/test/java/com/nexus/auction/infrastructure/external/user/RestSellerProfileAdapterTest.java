package com.nexus.auction.infrastructure.external.user;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RestSellerProfileAdapterTest {

    private HttpServer server;
    private String baseUrl;
    private final String expectedToken = "user-secret-token-789";

    private final AtomicReference<String> lastReceivedToken = new AtomicReference<>();
    private final AtomicReference<String> lastReceivedQuery = new AtomicReference<>();
    private final AtomicInteger callCount = new AtomicInteger(0);
    private final AtomicInteger responseStatusCode = new AtomicInteger(200);
    private final AtomicReference<String> responseJson = new AtomicReference<>();

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        int port = server.getAddress().getPort();
        baseUrl = "http://localhost:" + port;

        server.createContext("/api/v1/internal/users/sellers/batch", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                callCount.incrementAndGet();
                lastReceivedQuery.set(exchange.getRequestURI().getQuery());
                lastReceivedToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));

                int status = responseStatusCode.get();
                String body = responseJson.get() != null ? responseJson.get() : "{}";
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);

                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(status, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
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
    @DisplayName("getSellerNamesByIds: batches request with X-Internal-Token, caches 60s TTL, and avoids duplicate HTTP calls")
    void testGetSellerNamesByIds_BatchAndCache() {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();

        responseStatusCode.set(200);
        responseJson.set("""
                {
                  "success": true,
                  "data": [
                    {
                      "sellerId": "%s",
                      "sellerName": "Watch Boutique VN",
                      "storeName": "Watch Boutique VN",
                      "fullName": "Nguyen Van A",
                      "storeStatus": "ACTIVE"
                    },
                    {
                      "sellerId": "%s",
                      "sellerName": "Audio Lab",
                      "storeName": null,
                      "fullName": "Tran Van B",
                      "storeStatus": null
                    }
                  ]
                }
                """.formatted(seller1, seller2));

        RestSellerProfileAdapter adapter = new RestSellerProfileAdapter(baseUrl, expectedToken);

        Map<UUID, String> first = adapter.getSellerNamesByIds(List.of(seller1, seller2, seller1));
        assertEquals(2, first.size());
        assertEquals("Watch Boutique VN", first.get(seller1));
        assertEquals("Audio Lab", first.get(seller2));
        assertEquals(1, callCount.get());
        assertEquals(expectedToken, lastReceivedToken.get());
        assertTrue(lastReceivedQuery.get().contains(seller1.toString()));

        // Second call hits 60s TTL cache with 0 HTTP requests
        Map<UUID, String> second = adapter.getSellerNamesByIds(List.of(seller1, seller2));
        assertEquals(first, second);
        assertEquals(1, callCount.get());
    }

    @Test
    @DisplayName("getSellerNamesByIds: degrades gracefully on HTTP 500 or unreachable server")
    void testGetSellerNamesByIds_GracefulFallbackOnError() {
        UUID sellerId = UUID.randomUUID();
        responseStatusCode.set(500);
        responseJson.set("{\"success\":false}");

        RestSellerProfileAdapter adapter = new RestSellerProfileAdapter(baseUrl, expectedToken);
        Map<UUID, String> result = adapter.getSellerNamesByIds(List.of(sellerId));
        assertNotNull(result);
        assertTrue(result.isEmpty());

        RestSellerProfileAdapter unreachable = new RestSellerProfileAdapter("http://localhost:1", expectedToken);
        assertTrue(unreachable.getSellerNamesByIds(List.of(sellerId)).isEmpty());
    }

    @Test
    @DisplayName("productionToken: prod/staging profile rejects DEFAULT_TOKEN or blank token (fail-closed)")
    void testProductionToken_FailClosed() {
        for (String profile : new String[]{"prod", "production", "staging"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profile);

            assertThrows(IllegalStateException.class, () ->
                    new RestSellerProfileAdapter(baseUrl, RestSellerProfileAdapter.DEFAULT_TOKEN, env));
            assertThrows(IllegalStateException.class, () ->
                    new RestSellerProfileAdapter(baseUrl, "   ", env));
            assertDoesNotThrow(() ->
                    new RestSellerProfileAdapter(baseUrl, "secure-prod-token-999", env));
        }
    }
}
