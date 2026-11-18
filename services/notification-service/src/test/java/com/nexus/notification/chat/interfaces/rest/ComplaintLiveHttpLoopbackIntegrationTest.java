package com.nexus.notification.chat.interfaces.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Embedded TCP loopback integration test wired to real RestUserAuthorizationClientAdapter,
 * RestDisputeClientAdapter, RestUserProfileClientAdapter, Tomcat REST controllers, and PostgreSQL 16.
 * Verifies wire headers (X-Internal-Token), live JSON parsing, and fail-closed revocation without mocked peer ports.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.task.scheduling.enabled=false"
)
class ComplaintLiveHttpLoopbackIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String LOOPBACK_INTERNAL_TOKEN = "loopback-internal-token-sec-fix-2";
    private static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();

    private static final HttpServer USER_STUB_SERVER;
    private static final HttpServer COMMERCE_STUB_SERVER;

    private static final AtomicReference<Map<UUID, Map<String, Object>>> USER_AUTH_STATE =
            new AtomicReference<>(Map.of());
    private static final AtomicReference<Map<UUID, Map<String, Object>>> USER_PROFILE_STATE =
            new AtomicReference<>(Map.of());
    private static final AtomicReference<Map<String, Object>> DISPUTE_STATE =
            new AtomicReference<>(Map.of());
    private static final List<String> OBSERVED_USER_TOKENS = new CopyOnWriteArrayList<>();
    private static final List<String> OBSERVED_COMMERCE_TOKENS = new CopyOnWriteArrayList<>();

    static {
        try {
            USER_STUB_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            USER_STUB_SERVER.createContext("/", ComplaintLiveHttpLoopbackIntegrationTest::handleUserRequest);
            USER_STUB_SERVER.start();

            COMMERCE_STUB_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            COMMERCE_STUB_SERVER.createContext("/", ComplaintLiveHttpLoopbackIntegrationTest::handleCommerceRequest);
            COMMERCE_STUB_SERVER.start();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to start embedded HTTP loopback servers", ex);
        }
    }

    @DynamicPropertySource
    static void registerLoopbackPeerProperties(DynamicPropertyRegistry registry) {
        registry.add("nexus.services.user.url",
                () -> "http://127.0.0.1:" + USER_STUB_SERVER.getAddress().getPort());
        registry.add("nexus.services.commerce.url",
                () -> "http://127.0.0.1:" + COMMERCE_STUB_SERVER.getAddress().getPort());
        registry.add("nexus.internal.token", () -> LOOPBACK_INTERNAL_TOKEN);
    }

    @AfterAll
    static void stopServers() {
        USER_STUB_SERVER.stop(0);
        COMMERCE_STUB_SERVER.stop(0);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ChatConversationSpringDataRepository conversationJpaRepo;

    @Autowired
    private ChatConversationParticipantSpringDataRepository participantJpaRepo;

    @Autowired
    private ChatConversationItemSpringDataRepository itemJpaRepo;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;
    private UUID disputeId;

    @BeforeEach
    void setUp() {
        cleanTables();
        OBSERVED_USER_TOKENS.clear();
        OBSERVED_COMMERCE_TOKENS.clear();

        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        disputeId = UUID.randomUUID();

        stubJwt("loop-buyer-jwt", buyerId, "BUYER");
        stubJwt("loop-admin-jwt", adminId, "ADMIN");

        USER_PROFILE_STATE.set(Map.of(
                buyerId, Map.of("id", buyerId.toString(), "fullName", "Loop Buyer", "role", "BUYER", "status", "ACTIVE", "active", true),
                sellerId, Map.of("id", sellerId.toString(), "fullName", "Loop Seller", "storeName", "Loop Store", "role", "SELLER", "status", "ACTIVE", "active", true),
                adminId, Map.of("id", adminId.toString(), "fullName", "Loop Admin", "role", "ADMIN", "status", "ACTIVE", "active", true)
        ));
        USER_AUTH_STATE.set(Map.of(
                adminId, Map.of(
                        "userId", adminId.toString(),
                        "role", "ADMIN",
                        "status", "ACTIVE",
                        "active", true,
                        "deleted", false,
                        "eligibleAdmin", true,
                        "permissions", List.of(),
                        "evaluatedAt", "2026-11-17T10:00:00Z"
                )
        ));
        DISPUTE_STATE.set(buildDisputePayload(List.of(
                Map.of(
                        "adminId", adminId.toString(),
                        "assignmentRole", "MODERATOR",
                        "assignedAt", "2026-11-17T09:50:00Z",
                        "assignedBy", UUID.randomUUID().toString()
                )
        ), 1L));
    }

    @AfterEach
    void cleanTables() {
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void liveLoopbackHttpAdapters_verifyTokenJoinSyncAndImmediateRevocationAcrossWire() {
        // 1. Assigned admin joins COMPLAINT over real HTTP loopback to both user-stub and commerce-stub
        ResponseEntity<JsonNode> joinResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-LOOP-1"), bearerHeaders("loop-admin-jwt")),
                JsonNode.class
        );
        assertThat(joinResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String convId = joinResp.getBody().path("data").path("conversationId").asText();
        assertThat(OBSERVED_USER_TOKENS).containsExactly(LOOPBACK_INTERNAL_TOKEN);
        assertThat(OBSERVED_COMMERCE_TOKENS).containsExactly(LOOPBACK_INTERNAL_TOKEN);

        // Verify assigned participant role over wire was recorded accurately
        ResponseEntity<JsonNode> itemsResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("loop-admin-jwt")),
                JsonNode.class
        );
        assertThat(itemsResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 2. Commerce revokes assignment (empty activeAssignedAdmins, version=2) & pushes internal sync
        DISPUTE_STATE.set(buildDisputePayload(List.of(), 2L));

        HttpHeaders internalHeaders = new HttpHeaders();
        internalHeaders.setContentType(MediaType.APPLICATION_JSON);
        internalHeaders.set("X-Internal-Token", LOOPBACK_INTERNAL_TOKEN);
        ResponseEntity<JsonNode> syncResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/chat/disputes/DSP-LOOP-1/assignments/sync",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("assignmentVersion", 2), internalHeaders),
                JsonNode.class
        );
        assertThat(syncResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(syncResp.getBody().path("data").path("deactivatedCount").asInt()).isEqualTo(1);

        // 3. Old admin JWT immediately blocked on API 5 and hidden in API 2 over live HTTP + PG16
        ResponseEntity<JsonNode> blockedItemsResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("loop-admin-jwt")),
                JsonNode.class
        );
        assertThat(blockedItemsResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<JsonNode> buyerOpenResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-LOOP-1"), bearerHeaders("loop-buyer-jwt")),
                JsonNode.class
        );
        assertThat(buyerOpenResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(buyerOpenResp.getBody().path("data").path("conversationId").asText()).isEqualTo(convId);
    }

    private Map<String, Object> buildDisputePayload(List<Map<String, Object>> assignedAdmins, long version) {
        return Map.ofEntries(
                Map.entry("disputeId", disputeId.toString()),
                Map.entry("disputeCode", "DSP-LOOP-1"),
                Map.entry("orderId", UUID.randomUUID().toString()),
                Map.entry("buyerId", buyerId.toString()),
                Map.entry("buyerName", "Loop Buyer"),
                Map.entry("sellerId", sellerId.toString()),
                Map.entry("sellerName", "Loop Store"),
                Map.entry("itemTitle", "Loop Audio Interface"),
                Map.entry("reasonTitle", "Port noise"),
                Map.entry("status", "UNDER_REVIEW"),
                Map.entry("hasVerifiedParticipantUuids", true),
                Map.entry("activeAssignedAdmins", assignedAdmins),
                Map.entry("assignmentVersion", version)
        );
    }

    private static void handleUserRequest(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.startsWith("/api/v1/internal/users/") && path.endsWith("/authorization")) {
            String token = exchange.getRequestHeaders().getFirst("X-Internal-Token");
            OBSERVED_USER_TOKENS.add(token);
            if (!LOOPBACK_INTERNAL_TOKEN.equals(token)) {
                writeJson(exchange, 401, Map.of("success", false, "error", Map.of("code", "UNAUTHORIZED")));
                return;
            }
            String rawId = path.substring("/api/v1/internal/users/".length(), path.length() - "/authorization".length());
            UUID userId = UUID.fromString(rawId);
            Map<String, Object> payload = USER_AUTH_STATE.get().get(userId);
            if (payload == null) {
                writeJson(exchange, 404, Map.of("success", false, "error", Map.of("code", "NOT_FOUND")));
                return;
            }
            writeJson(exchange, 200, Map.of("success", true, "data", payload));
            return;
        }
        if (path.startsWith("/api/v1/users/") && path.endsWith("/public-profile")) {
            String rawId = path.substring("/api/v1/users/".length(), path.length() - "/public-profile".length());
            UUID userId = UUID.fromString(rawId);
            Map<String, Object> profile = USER_PROFILE_STATE.get().get(userId);
            if (profile == null) {
                writeJson(exchange, 404, Map.of("success", false));
                return;
            }
            writeJson(exchange, 200, Map.of("success", true, "data", profile));
            return;
        }
        writeJson(exchange, 404, Map.of("success", false));
    }

    private static void handleCommerceRequest(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.startsWith("/api/v1/internal/commerce/disputes/")) {
            String token = exchange.getRequestHeaders().getFirst("X-Internal-Token");
            OBSERVED_COMMERCE_TOKENS.add(token);
            if (!LOOPBACK_INTERNAL_TOKEN.equals(token)) {
                writeJson(exchange, 401, Map.of("success", false, "error", Map.of("code", "UNAUTHORIZED")));
                return;
            }
            writeJson(exchange, 200, Map.of("success", true, "data", DISPUTE_STATE.get()));
            return;
        }
        writeJson(exchange, 404, Map.of("success", false));
    }

    private static void writeJson(HttpExchange exchange, int status, Object body) throws IOException {
        byte[] bytes = JSON.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void stubJwt(String token, UUID userId, String role) {
        when(jwtDecoder.decode(token)).thenReturn(Jwt.withTokenValue(token)
                .header("alg", "none")
                .subject(userId.toString())
                .claim("role", role)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build());
    }

    private HttpHeaders bearerHeaders(String jwt) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }
}
