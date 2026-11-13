package com.nexus.auction.infrastructure.external.fulfillment;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.auction.application.port.out.InventoryReservationPort.ReservationResult;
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
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RestInventoryReservationAdapterTest {

    private HttpServer server;
    private int port;
    private String baseUrl;
    private final String expectedToken = "test-secret-token-123";

    private final AtomicReference<String> lastReceivedToken = new AtomicReference<>();
    private final AtomicReference<String> lastReceivedPath = new AtomicReference<>();
    private final AtomicReference<String> lastReceivedMethod = new AtomicReference<>();
    private final AtomicBoolean returnUnauthorized = new AtomicBoolean(false);
    private final AtomicBoolean returnServerError = new AtomicBoolean(false);

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        port = server.getAddress().getPort();
        baseUrl = "http://localhost:" + port;

        server.createContext("/api/v1/internal/inventory/reservations", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                lastReceivedPath.set(exchange.getRequestURI().getPath());
                lastReceivedMethod.set(exchange.getRequestMethod());
                lastReceivedToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));

                exchange.getResponseHeaders().set("Content-Type", "application/json");
                if (returnUnauthorized.get()) {
                    String err = "{\"success\":false,\"error\":{\"code\":\"INVALID_INTERNAL_TOKEN\"}}";
                    exchange.sendResponseHeaders(401, err.getBytes(StandardCharsets.UTF_8).length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(err.getBytes(StandardCharsets.UTF_8));
                    }
                    return;
                }

                if (returnServerError.get()) {
                    String err = "{\"success\":false,\"error\":{\"code\":\"INTERNAL_ERROR\"}}";
                    exchange.sendResponseHeaders(500, err.getBytes(StandardCharsets.UTF_8).length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(err.getBytes(StandardCharsets.UTF_8));
                    }
                    return;
                }

                String path = exchange.getRequestURI().getPath();
                if (path.endsWith("/release")) {
                    String res = "{\"status\":\"RELEASED\",\"reservationId\":\"RES-12345\"}";
                    exchange.sendResponseHeaders(200, res.getBytes(StandardCharsets.UTF_8).length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(res.getBytes(StandardCharsets.UTF_8));
                    }
                } else {
                    String res = "{\"reservationId\":\"RES-99999\",\"status\":\"ACTIVE\"}";
                    exchange.sendResponseHeaders(200, res.getBytes(StandardCharsets.UTF_8).length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(res.getBytes(StandardCharsets.UTF_8));
                    }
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
    @DisplayName("reserveInventory: Forward token X-Internal-Token and parse reservationId successfully")
    void testReserveInventory_Success() {
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, expectedToken, false);

        UUID skuId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        ReservationResult result = adapter.reserveInventory(skuId, auctionId, 1, 3600);

        assertTrue(result.success());
        assertEquals("RES-99999", result.reservationId());
        assertEquals(expectedToken, lastReceivedToken.get());
        assertEquals("/api/v1/internal/inventory/reservations", lastReceivedPath.get());
        assertEquals("POST", lastReceivedMethod.get());
    }

    @Test
    @DisplayName("releaseReservation: Forward token X-Internal-Token")
    void testReleaseReservation_Success() {
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, expectedToken, false);

        UUID skuId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        adapter.releaseReservation("RES-12345", skuId, auctionId, "AUCTION_CANCELLED");

        assertEquals(expectedToken, lastReceivedToken.get());
        assertTrue(lastReceivedPath.get().contains("/release"));
        assertEquals("POST", lastReceivedMethod.get());
    }

    @Test
    @DisplayName("reserveInventory: Fulfillment returns 401 Unauthorized -> throws BusinessException")
    void testReserveInventory_Unauthorized() {
        returnUnauthorized.set(true);
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, expectedToken, false);

        UUID skuId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.reserveInventory(skuId, auctionId, 1, 3600)
        );
        assertEquals(AuctionErrorCode.INVENTORY_RESERVATION_FAILED, be.getErrorCode());
        assertTrue(be.getMessage().contains("401"));
    }

    @Test
    @DisplayName("reserveInventory: Fulfillment returns 500 Internal Server Error -> throws BusinessException")
    void testReserveInventory_ServerError() {
        returnServerError.set(true);
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, expectedToken, false);

        UUID skuId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        BusinessException be = assertThrows(BusinessException.class, () ->
                adapter.reserveInventory(skuId, auctionId, 1, 3600)
        );
        assertEquals(AuctionErrorCode.INVENTORY_RESERVATION_FAILED, be.getErrorCode());
    }

    @Test
    @DisplayName("reserveInventory: devFallbackEnabled=true with test profile generates mock reservation without HTTP call")
    void testReserveInventory_DevFallback() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("test");
        RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter("http://localhost:1", expectedToken, true, env);

        ReservationResult result = adapter.reserveInventory(UUID.randomUUID(), UUID.randomUUID(), 1, 3600);

        assertTrue(result.success());
        assertNotNull(result.reservationId());
        assertTrue(result.reservationId().startsWith("RES-AUC-"));
    }

    @Test
    @DisplayName("devFallback: allowlisted profiles (local, dev, test) enable fallback")
    void testDevFallback_AllowlistedProfiles() {
        for (String profile : new String[]{"local", "dev", "test"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profile);
            RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, expectedToken, true, env);
            assertTrue(adapter.isDevFallbackEnabled(), "Profile '" + profile + "' should allow dev fallback");
        }
    }

    @Test
    @DisplayName("devFallback: forbidden profiles (staging, prod, production, default), empty profiles, or null env force devFallback=false")
    void testDevFallback_DisallowedProfiles() {
        for (String profile : new String[]{"staging", "prod", "production", "default"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profile);
            RestInventoryReservationAdapter adapter = new RestInventoryReservationAdapter(baseUrl, "custom-secure-token-123", true, env);
            assertFalse(adapter.isDevFallbackEnabled(), "Profile '" + profile + "' must disallow dev fallback");
        }

        // Empty profiles
        MockEnvironment emptyEnv = new MockEnvironment();
        RestInventoryReservationAdapter adapterEmpty = new RestInventoryReservationAdapter(baseUrl, expectedToken, true, emptyEnv);
        assertFalse(adapterEmpty.isDevFallbackEnabled(), "Empty profiles must disallow dev fallback");

        // Null environment
        RestInventoryReservationAdapter adapterNull = new RestInventoryReservationAdapter(baseUrl, expectedToken, true, null);
        assertFalse(adapterNull.isDevFallbackEnabled(), "Null environment must disallow dev fallback");

        // devFallback requested as false on dev profile
        MockEnvironment devEnv = new MockEnvironment();
        devEnv.setActiveProfiles("dev");
        RestInventoryReservationAdapter adapterFalse = new RestInventoryReservationAdapter(baseUrl, expectedToken, false, devEnv);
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
                    new RestInventoryReservationAdapter(baseUrl, RestInventoryReservationAdapter.DEFAULT_TOKEN, false, env)
            );
            assertTrue(exDefault.getMessage().contains("fail-closed startup"));

            // Blank token throws IllegalStateException
            IllegalStateException exBlank = assertThrows(IllegalStateException.class, () ->
                    new RestInventoryReservationAdapter(baseUrl, "   ", false, env)
            );
            assertTrue(exBlank.getMessage().contains("fail-closed startup"));

            // Custom token succeeds
            assertDoesNotThrow(() ->
                    new RestInventoryReservationAdapter(baseUrl, "custom-super-secret-token", false, env)
            );
        }

        // Non-restricted profiles (dev, test, local) can use DEFAULT_TOKEN
        for (String devProfile : new String[]{"dev", "test", "local"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(devProfile);
            assertDoesNotThrow(() ->
                    new RestInventoryReservationAdapter(baseUrl, RestInventoryReservationAdapter.DEFAULT_TOKEN, false, env)
            );
        }
    }
}
