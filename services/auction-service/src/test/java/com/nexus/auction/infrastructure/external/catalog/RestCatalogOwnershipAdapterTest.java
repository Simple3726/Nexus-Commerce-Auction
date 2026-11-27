package com.nexus.auction.infrastructure.external.catalog;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.auction.application.port.out.CatalogOwnershipPort.SkuProductSnapshot;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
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
import org.springframework.mock.env.MockEnvironment;

class RestCatalogOwnershipAdapterTest {

    private HttpServer server;
    private int port;
    private String baseUrl;
    private final String expectedToken = "catalog-secret-token-456";

    private final AtomicReference<String> lastReceivedToken = new AtomicReference<>();
    private final AtomicReference<String> lastReceivedPath = new AtomicReference<>();
    private final AtomicInteger responseStatusCode = new AtomicInteger(200);
    private final AtomicReference<String> responseJson = new AtomicReference<>();

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        port = server.getAddress().getPort();
        baseUrl = "http://localhost:" + port;

        server.createContext("/api/v1/internal/catalog/skus/", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                lastReceivedPath.set(exchange.getRequestURI().toString());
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
    @DisplayName("verifyOwnershipAndGetSnapshot: Parse valid JSON with eligible=true, extracts name and image")
    void testVerifyOwnership_Success() {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        String json = """
                {
                  "success": true,
                  "message": "SKU ownership verified successfully",
                  "data": {
                    "productId": "%s",
                    "variantId": "%s",
                    "sku": "ROLEX-SUB-01",
                    "sellerId": "%s",
                    "productName": "Rolex Submariner Date",
                    "imageUrl": "https://cdn.nexus.com/rolex.jpg",
                    "status": "ACTIVE",
                    "variantStatus": "ACTIVE",
                    "eligible": true
                  }
                }
                """.formatted(productId, skuId, sellerId);

        responseStatusCode.set(200);
        responseJson.set(json);

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);
        SkuProductSnapshot snapshot = adapter.verifyOwnershipAndGetSnapshot(sellerId, productId, skuId, "Fallback Name", "Fallback Img");

        assertNotNull(snapshot);
        assertTrue(snapshot.eligible());
        assertEquals("Rolex Submariner Date", snapshot.productName());
        assertEquals("https://cdn.nexus.com/rolex.jpg", snapshot.imageUrl());
        assertEquals("ROLEX-SUB-01", snapshot.skuCode());
        assertEquals(productId, snapshot.productId());
        assertEquals(skuId, snapshot.skuId());
        assertEquals(expectedToken, lastReceivedToken.get());
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: eligible=false throws PRODUCT_NOT_ELIGIBLE_FOR_AUCTION")
    void testVerifyOwnership_Ineligible() {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        String json = """
                {
                  "success": true,
                  "message": "SKU ownership verified successfully",
                  "data": {
                    "productId": "%s",
                    "variantId": "%s",
                    "sku": "ROLEX-SUB-01",
                    "sellerId": "%s",
                    "productName": "Rolex Submariner Date",
                    "eligible": false,
                    "ineligibleReason": "Sản phẩm chưa ở trạng thái ACTIVE"
                  }
                }
                """.formatted(productId, skuId, sellerId);

        responseStatusCode.set(200);
        responseJson.set(json);

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(sellerId, productId, skuId, "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, be.getErrorCode());
        assertTrue(be.getMessage().contains("chưa ở trạng thái ACTIVE"));
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: ProductId mismatch throws FORBIDDEN_SELLER_OWNERSHIP")
    void testVerifyOwnership_ProductIdMismatch() {
        UUID sellerId = UUID.randomUUID();
        UUID requestedProductId = UUID.randomUUID();
        UUID catalogProductId = UUID.randomUUID(); // Different ID
        UUID skuId = UUID.randomUUID();

        String json = """
                {
                  "success": true,
                  "data": {
                    "productId": "%s",
                    "variantId": "%s",
                    "sku": "ROLEX-SUB-01",
                    "sellerId": "%s",
                    "productName": "Rolex Submariner Date",
                    "eligible": true
                  }
                }
                """.formatted(catalogProductId, skuId, sellerId);

        responseStatusCode.set(200);
        responseJson.set(json);

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(sellerId, requestedProductId, skuId, "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP, be.getErrorCode());
        assertTrue(be.getMessage().contains("không khớp"));
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: Catalog 403 Forbidden throws FORBIDDEN_SELLER_OWNERSHIP")
    void testVerifyOwnership_Http403Forbidden() {
        responseStatusCode.set(403);
        responseJson.set("{\"success\":false,\"error\":{\"code\":\"CAT_UNAUTHORIZED_ACCESS\",\"message\":\"Forbidden\"}}");

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP, be.getErrorCode());
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: Catalog 404 Not Found throws PRODUCT_NOT_ELIGIBLE_FOR_AUCTION")
    void testVerifyOwnership_Http404NotFound() {
        responseStatusCode.set(404);
        responseJson.set("{\"success\":false,\"error\":{\"code\":\"CAT_VARIANT_NOT_FOUND\",\"message\":\"Not found\"}}");

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, be.getErrorCode());
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: Catalog 401 Unauthorized throws PRODUCT_NOT_ELIGIBLE_FOR_AUCTION")
    void testVerifyOwnership_Http401Unauthorized() {
        responseStatusCode.set(401);
        responseJson.set("{\"success\":false,\"error\":{\"code\":\"CAT_INVALID_INTERNAL_TOKEN\",\"message\":\"Invalid token\"}}");

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "Fallback", "Fallback")
        );
        assertEquals(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, be.getErrorCode());
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: devFallbackEnabled=true with test profile returns fallback snapshot without HTTP call")
    void testVerifyOwnership_DevFallback() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("test");
        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter("http://localhost:1", expectedToken, true, env);

        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        SkuProductSnapshot snapshot = adapter.verifyOwnershipAndGetSnapshot(sellerId, productId, skuId, "Fallback Watch", "https://img.com/watch.jpg");

        assertNotNull(snapshot);
        assertTrue(snapshot.eligible());
        assertEquals("Fallback Watch", snapshot.productName());
        assertEquals("https://img.com/watch.jpg", snapshot.imageUrl());
    }

    @Test
    @DisplayName("devFallback: allowlisted profiles (local, dev, test) enable fallback")
    void testDevFallback_AllowlistedProfiles() {
        for (String profile : new String[]{"local", "dev", "test"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profile);
            RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, true, env);
            assertTrue(adapter.isDevFallbackEnabled(), "Profile '" + profile + "' should allow dev fallback");
        }
    }

    @Test
    @DisplayName("devFallback: forbidden profiles (staging, prod, production, default), empty profiles, or null env force devFallback=false")
    void testDevFallback_DisallowedProfiles() {
        for (String profile : new String[]{"staging", "prod", "production", "default"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profile);
            RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, "custom-secure-token-123", true, env);
            assertFalse(adapter.isDevFallbackEnabled(), "Profile '" + profile + "' must disallow dev fallback");
        }

        // Empty profiles
        MockEnvironment emptyEnv = new MockEnvironment();
        RestCatalogOwnershipAdapter adapterEmpty = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, true, emptyEnv);
        assertFalse(adapterEmpty.isDevFallbackEnabled(), "Empty profiles must disallow dev fallback");

        // Null environment
        RestCatalogOwnershipAdapter adapterNull = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, true, null);
        assertFalse(adapterNull.isDevFallbackEnabled(), "Null environment must disallow dev fallback");

        // devFallback requested as false on dev profile
        MockEnvironment devEnv = new MockEnvironment();
        devEnv.setActiveProfiles("dev");
        RestCatalogOwnershipAdapter adapterFalse = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false, devEnv);
        assertFalse(adapterFalse.isDevFallbackEnabled(), "requestedFallback=false must yield false");
    }

    @Test
    @DisplayName("productionToken: prod/staging with DEFAULT_TOKEN or blank token throws IllegalStateException; custom token succeeds")
    void testProductionToken_FailClosed() {
        for (String restrictedProfile : new String[]{"prod", "production", "staging"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(restrictedProfile);

            // Default token throws IllegalStateException
            IllegalStateException exDefault = assertThrows(IllegalStateException.class, () ->
                    new RestCatalogOwnershipAdapter(baseUrl, RestCatalogOwnershipAdapter.DEFAULT_TOKEN, false, env)
            );
            assertTrue(exDefault.getMessage().contains("fail-closed startup"));

            // Blank token throws IllegalStateException
            IllegalStateException exBlank = assertThrows(IllegalStateException.class, () ->
                    new RestCatalogOwnershipAdapter(baseUrl, "   ", false, env)
            );
            assertTrue(exBlank.getMessage().contains("fail-closed startup"));

            // Custom token succeeds
            assertDoesNotThrow(() ->
                    new RestCatalogOwnershipAdapter(baseUrl, "custom-super-secret-token", false, env)
            );
        }

        // Non-restricted profiles (dev, test, local) can use DEFAULT_TOKEN
        for (String devProfile : new String[]{"dev", "test", "local"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(devProfile);
            assertDoesNotThrow(() ->
                    new RestCatalogOwnershipAdapter(baseUrl, RestCatalogOwnershipAdapter.DEFAULT_TOKEN, false, env)
            );
        }
    }

    @Test
    @DisplayName("getSnapshotsBySkuIds: calls batch endpoint once, caches 60s TTL, and degrades gracefully on error")
    void testGetSnapshotsBySkuIds_BatchCacheAndFallback() {
        UUID prodId = UUID.randomUUID();
        UUID sku1 = UUID.randomUUID();
        UUID sku2 = UUID.randomUUID();
        AtomicInteger batchCalls = new AtomicInteger(0);

        server.removeContext("/api/v1/internal/catalog/skus/");
        server.createContext("/api/v1/internal/catalog/skus/batch", exchange -> {
            batchCalls.incrementAndGet();
            lastReceivedToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
            lastReceivedPath.set(exchange.getRequestURI().toString());
            String body = """
                    {
                      "success": true,
                      "data": [
                        {
                          "productId": "%s",
                          "variantId": "%s",
                          "sku": "PLANAR-STD-01",
                          "productName": "HiFiMan Susvara",
                          "imageUrl": "https://cdn.nexus.com/susvara.jpg"
                        },
                        {
                          "productId": "%s",
                          "variantId": "%s",
                          "sku": "PLANAR-PRO-02",
                          "productName": "HiFiMan Susvara",
                          "imageUrl": "https://cdn.nexus.com/susvara-pro.jpg"
                        }
                      ]
                    }
                    """.formatted(prodId, sku1, prodId, sku2);
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);
        var first = adapter.getSnapshotsBySkuIds(java.util.List.of(sku1, sku2, sku1));
        assertEquals(2, first.size());
        assertEquals("PLANAR-STD-01", first.get(sku1).skuCode());
        assertEquals("PLANAR-PRO-02", first.get(sku2).skuCode());
        assertEquals(1, batchCalls.get());
        assertEquals(expectedToken, lastReceivedToken.get());

        // Second call uses 60s TTL cache -> 0 HTTP requests
        var second = adapter.getSnapshotsBySkuIds(java.util.List.of(sku1, sku2));
        assertEquals(2, second.size());
        assertEquals(1, batchCalls.get());

        // Unreachable URL degrades gracefully to empty map
        RestCatalogOwnershipAdapter unreachable = new RestCatalogOwnershipAdapter("http://localhost:1", expectedToken, false);
        assertTrue(unreachable.getSnapshotsBySkuIds(java.util.List.of(sku1)).isEmpty());
    }

    @Test
    @DisplayName("verifyOwnershipAndGetSnapshot: extracts full product/seller snapshot, canonical variantId, and rejects missing productId")
    void testVerifyOwnership_FullSnapshotAndMissingProductIdFailClosed() {
        UUID sellerId = UUID.randomUUID();
        UUID canonicalProductId = UUID.randomUUID();
        UUID canonicalVariantId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();

        String enrichedJson = """
                {
                  "success": true,
                  "data": {
                    "productId": "%s",
                    "variantId": "%s",
                    "sku": "LEICA-M6-TI",
                    "sellerId": "%s",
                    "productName": "Leica M6 Titanium",
                    "productDescription": "Fullset box giấy tờ sưu tầm",
                    "productCondition": "USED",
                    "categoryName": "Máy ảnh cổ điển",
                    "variantName": "Titanium Body Only",
                    "imageUrl": "https://cdn.nexus.com/leica-1.jpg",
                    "imageUrls": [
                      "https://cdn.nexus.com/leica-1.jpg",
                      "https://cdn.nexus.com/leica-2.jpg"
                    ],
                    "sellerName": "Saigon Analog House",
                    "sellerAvatarUrl": "https://cdn.nexus.com/saigon-avatar.jpg",
                    "sellerStoreId": "%s",
                    "eligible": true
                  }
                }
                """.formatted(canonicalProductId, canonicalVariantId, sellerId, storeId);

        responseStatusCode.set(200);
        responseJson.set(enrichedJson);

        RestCatalogOwnershipAdapter adapter = new RestCatalogOwnershipAdapter(baseUrl, expectedToken, false);
        // Caller passes null productId and canonicalProductId as skuId (legacy single-variant lookup)
        SkuProductSnapshot snapshot = adapter.verifyOwnershipAndGetSnapshot(sellerId, null, canonicalProductId, null, null);

        assertEquals(canonicalProductId, snapshot.productId());
        assertEquals(canonicalVariantId, snapshot.skuId());
        assertEquals("LEICA-M6-TI", snapshot.skuCode());
        assertEquals("Fullset box giấy tờ sưu tầm", snapshot.productDescription());
        assertEquals("USED", snapshot.productCondition());
        assertEquals("Máy ảnh cổ điển", snapshot.categoryName());
        assertEquals("Titanium Body Only", snapshot.variantName());
        assertEquals(java.util.List.of("https://cdn.nexus.com/leica-1.jpg", "https://cdn.nexus.com/leica-2.jpg"), snapshot.imageUrls());
        assertEquals("Saigon Analog House", snapshot.sellerName());
        assertEquals("https://cdn.nexus.com/saigon-avatar.jpg", snapshot.sellerAvatarUrl());
        assertEquals(storeId, snapshot.sellerStoreId());

        // Missing productId in catalog response must fail-closed
        responseJson.set("""
                {
                  "success": true,
                  "data": {
                    "variantId": "%s",
                    "productName": "Orphan SKU",
                    "eligible": true
                  }
                }
                """.formatted(canonicalVariantId));
        BusinessException ex = assertThrows(BusinessException.class, () ->
                adapter.verifyOwnershipAndGetSnapshot(sellerId, canonicalProductId, canonicalVariantId, "Fallback", null));
        assertEquals(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, ex.getErrorCode());
    }
}

