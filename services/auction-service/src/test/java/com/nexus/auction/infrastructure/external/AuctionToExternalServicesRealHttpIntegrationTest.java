package com.nexus.auction.infrastructure.external;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.auction.application.port.out.CatalogOwnershipPort.SkuProductSnapshot;
import com.nexus.auction.application.port.out.InventoryReservationPort.ReservationResult;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.infrastructure.external.catalog.RestCatalogOwnershipAdapter;
import com.nexus.auction.infrastructure.external.fulfillment.RestInventoryReservationAdapter;
import com.nexus.common.exception.BusinessException;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Real HTTP Integration Test:
 * Tests Auction -> Catalog HTTP and Auction -> Fulfillment HTTP over actual TCP network sockets.
 */
class AuctionToExternalServicesRealHttpIntegrationTest {

    private static HttpServer catalogServer;
    private static HttpServer fulfillmentServer;
    private static int catalogPort;
    private static int fulfillmentPort;

    private static final String INTERNAL_TOKEN = "nexus-internal-real-secret-token";
    private static final UUID INELIGIBLE_SKU_ID = UUID.fromString("99999999-9999-9999-9999-999999999999");
    private static final AtomicReference<String> catalogReceivedToken = new AtomicReference<>();
    private static final AtomicReference<String> fulfillmentReceivedToken = new AtomicReference<>();

    @BeforeAll
    static void startServers() throws IOException {
        // 1. Catalog HTTP Server
        catalogServer = HttpServer.create(new InetSocketAddress(0), 0);
        catalogPort = catalogServer.getAddress().getPort();
        catalogServer.createContext("/api/v1/internal/catalog/skus/", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                catalogReceivedToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
                String path = exchange.getRequestURI().toString();

                if (path.contains(INELIGIBLE_SKU_ID.toString())) {
                    String json = """
                            {
                              "success": true,
                              "data": {
                                "productId": "11111111-1111-1111-1111-111111111111",
                                "variantId": "22222222-2222-2222-2222-222222222222",
                                "sku": "INELIGIBLE-SKU",
                                "eligible": false,
                                "ineligibleReason": "Biến thể SKU đã hết hàng"
                              }
                            }
                            """;
                    byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(200, bytes.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(bytes);
                    }
                    return;
                }

                String json = """
                        {
                          "success": true,
                          "message": "SKU ownership verified successfully",
                          "data": {
                            "productId": "11111111-1111-1111-1111-111111111111",
                            "variantId": "22222222-2222-2222-2222-222222222222",
                            "sku": "ROLEX-DATEJUST-36",
                            "sellerId": "33333333-3333-3333-3333-333333333333",
                            "productName": "Rolex Datejust 36mm",
                            "imageUrl": "https://cdn.nexus.com/datejust.jpg",
                            "status": "ACTIVE",
                            "variantStatus": "ACTIVE",
                            "eligible": true
                          }
                        }
                        """;
                byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            }
        });
        catalogServer.start();

        // 2. Fulfillment HTTP Server
        fulfillmentServer = HttpServer.create(new InetSocketAddress(0), 0);
        fulfillmentPort = fulfillmentServer.getAddress().getPort();
        fulfillmentServer.createContext("/api/v1/internal/inventory/reservations", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                fulfillmentReceivedToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
                String path = exchange.getRequestURI().getPath();

                if (path.endsWith("/release")) {
                    String json = "{\"status\":\"RELEASED\",\"reservationId\":\"RES-REAL-001\"}";
                    byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(200, bytes.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(bytes);
                    }
                } else {
                    String json = "{\"reservationId\":\"RES-REAL-001\",\"status\":\"ACTIVE\"}";
                    byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(200, bytes.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(bytes);
                    }
                }
            }
        });
        fulfillmentServer.start();
    }

    @AfterAll
    static void stopServers() {
        if (catalogServer != null) {
            catalogServer.stop(0);
        }
        if (fulfillmentServer != null) {
            fulfillmentServer.stop(0);
        }
    }

    @Test
    @DisplayName("Real HTTP: Auction -> Catalog verifyOwnership sends token and parses snapshot")
    void testAuctionToCatalogRealHttp_Success() {
        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(
                "http://localhost:" + catalogPort, INTERNAL_TOKEN, false);

        UUID sellerId = UUID.fromString("33333333-3333-3333-3333-333333333333");
        UUID productId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID skuId = UUID.fromString("22222222-2222-2222-2222-222222222222");

        SkuProductSnapshot snapshot = adapter.verifyOwnershipAndGetSnapshot(
                sellerId, productId, skuId, "Fallback Name", "Fallback Img");

        assertNotNull(snapshot);
        assertTrue(snapshot.eligible());
        assertEquals("Rolex Datejust 36mm", snapshot.productName());
        assertEquals("https://cdn.nexus.com/datejust.jpg", snapshot.imageUrl());
        assertEquals(INTERNAL_TOKEN, catalogReceivedToken.get());
    }

    @Test
    @DisplayName("Real HTTP: Auction -> Catalog with ineligible SKU throws PRODUCT_NOT_ELIGIBLE_FOR_AUCTION")
    void testAuctionToCatalogRealHttp_Ineligible_Throws() {
        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(
                "http://localhost:" + catalogPort, INTERNAL_TOKEN, false);

        UUID sellerId = UUID.fromString("33333333-3333-3333-3333-333333333333");
        UUID productId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID skuId = INELIGIBLE_SKU_ID;

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(sellerId, productId, skuId, "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, be.getErrorCode());
    }

    @Test
    @DisplayName("Real HTTP: Auction -> Fulfillment reserve & release sends token and parses reservationId")
    void testAuctionToFulfillmentRealHttp_Success() {
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(
                "http://localhost:" + fulfillmentPort, INTERNAL_TOKEN, false);

        UUID skuId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        // 1. Reserve
        ReservationResult result = adapter.reserveInventory(skuId, auctionId, 1, 3600);
        assertTrue(result.success());
        assertEquals("RES-REAL-001", result.reservationId());
        assertEquals(INTERNAL_TOKEN, fulfillmentReceivedToken.get());

        // 2. Release
        fulfillmentReceivedToken.set(null);
        adapter.releaseReservation("RES-REAL-001", skuId, auctionId, "AUCTION_CLOSED");
        assertEquals(INTERNAL_TOKEN, fulfillmentReceivedToken.get());
    }
}
