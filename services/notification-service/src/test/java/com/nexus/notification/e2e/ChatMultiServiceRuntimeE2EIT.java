package com.nexus.notification.e2e;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.infrastructure.websocket.DockerContainerAvailableCondition;
import java.io.IOException;
import java.lang.reflect.Type;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.testcontainers.Testcontainers;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Real Multi-Service End-to-End Runtime Verification (FLOW 1 .. FLOW 10).
 * Boots isolated Testcontainers (PostgreSQL 16 with 00_local_override.sql schemas, Redis 7, Private MinIO,
 * and Nginx API Gateway from infra-api-gateway:latest) + 5 real packaged Spring Boot microservice JVMs:
 * user-service, catalog-service, auction-service, commerce-service, notification-service.
 *
 * Uses REAL RS256 JWTs signed by user-service, REAL JWKS verification, non-default INTERNAL_API_TOKEN,
 * and ZERO mocked domain clients or test security bypasses.
 */
@ExtendWith(DockerContainerAvailableCondition.class)
class ChatMultiServiceRuntimeE2EIT {

    private static final String RUNTIME_INTERNAL_TOKEN = "e2e-runtime-non-default-internal-token-" + UUID.randomUUID();
    private static final String RUNTIME_ATTACHMENT_SECRET = "e2e-runtime-non-default-attachment-secret-" + UUID.randomUUID();
    private static final String ROOT_ADMIN_EMAIL = "adminnexus2@gmail.com";
    private static final String ROOT_ADMIN_ID = "0c11b6db-53ea-4646-9034-5d327b77553c";
    private static final String E2E_PASSWORD = "NexusE2e#Pass2026";
    private static final UUID PRODUCT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000001");

    private static final byte[] VALID_PNG_BYTES = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
            0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
            0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
            0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, (byte) 0xC4, (byte) 0x89
    };

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    private static PostgreSQLContainer<?> postgres;
    private static GenericContainer<?> redis;
    private static GenericContainer<?> minio;
    private static GenericContainer<?> gateway;

    private static int userPort;
    private static int catalogPort;
    private static int auctionPort;
    private static int commercePort;
    private static int notificationPort;

    private static final List<Process> SERVICE_PROCESSES = new ArrayList<>();
    private static String gatewayBaseUrl;
    private static String wsGatewayUrl;
    private static String jdbcPostgresUrl;

    @BeforeAll
    static void startIsolatedEnvironment() throws Exception {
        Path repoRoot = locateRepoRoot();
        Path logDir = repoRoot.resolve("services/notification-service/target/e2e-logs");
        Files.createDirectories(logDir);

        userPort = allocateFreePort();
        catalogPort = allocateFreePort();
        auctionPort = allocateFreePort();
        commercePort = allocateFreePort();
        notificationPort = allocateFreePort();

        postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
                .withDatabaseName("postgres")
                .withUsername("postgres")
                .withPassword("postgres");
        postgres.start();
        jdbcPostgresUrl = postgres.getJdbcUrl();

        // Execute infra/db-init/00_local_override.sql verbatim for schemas & least-privilege roles
        String initSql = Files.readString(repoRoot.resolve("infra/db-init/00_local_override.sql"), StandardCharsets.UTF_8);
        try (Connection conn = DriverManager.getConnection(jdbcPostgresUrl, "postgres", "postgres");
             Statement stmt = conn.createStatement()) {
            stmt.execute(initSql);
        }

        redis = new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
                .withExposedPorts(6379);
        redis.start();

        minio = new GenericContainer<>(DockerImageName.parse("elestio/minio:latest"))
                .withEnv("MINIO_ROOT_USER", "minioadmin")
                .withEnv("MINIO_ROOT_PASSWORD", "minioadmin")
                .withCommand("server", "/data", "--console-address", ":9001")
                .withExposedPorts(9000);
        minio.start();
        waitForHttpOk("http://" + minio.getHost() + ":" + minio.getMappedPort(9000) + "/minio/health/live", 30);

        String dbHost = postgres.getHost();
        String dbPort = String.valueOf(postgres.getMappedPort(5432));
        String redisHost = redis.getHost();
        String redisPort = String.valueOf(redis.getMappedPort(6379));
        String minioUrl = "http://" + minio.getHost() + ":" + minio.getMappedPort(9000);
        String jwksUri = "http://127.0.0.1:" + userPort + "/.well-known/jwks.json";

        // 1. Start user-service first so JWKS is live (never load host .env files; strictly isolated Testcontainer DB)
        Process userProc = launchServiceJar(repoRoot, "user-service", userPort, logDir, Map.ofEntries(
                Map.entry("USER_DB_URL", schemaUrl(dbHost, dbPort, "user_svc")),
                Map.entry("USER_FLYWAY_URL", schemaUrl(dbHost, dbPort, "user_svc")),
                Map.entry("USER_DB_USER", "user_app"),
                Map.entry("USER_DB_PASSWORD", "local_user_pw"),
                Map.entry("DB_MAX_POOL_SIZE", "2"),
                Map.entry("REDIS_HOST", redisHost),
                Map.entry("REDIS_PORT", redisPort),
                Map.entry("INTERNAL_API_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("NOTIFICATION_SERVICE_URL", "http://127.0.0.1:" + notificationPort),
                Map.entry("USER_OUTBOX_RELAY_ENABLED", "false")
        ));
        waitForHttpOk("http://127.0.0.1:" + userPort + "/.well-known/jwks.json", 60, userProc, logDir.resolve("user-service.log"));

        // Set known BCrypt password on seeded V5/V15 Root Admin in isolated test DB so real /api/v1/auth/login succeeds
        String encodedPw = new BCryptPasswordEncoder().encode(E2E_PASSWORD);
        try (Connection conn = DriverManager.getConnection(jdbcPostgresUrl, "postgres", "postgres");
             PreparedStatement ps = conn.prepareStatement(
                     "UPDATE user_svc.users SET password_hash = ?, status = 'ACTIVE', active = TRUE WHERE id = ?::uuid")) {
            ps.setString(1, encodedPw);
            ps.setString(2, ROOT_ADMIN_ID);
            assertThat(ps.executeUpdate()).isEqualTo(1);
        }

        // 2. Start catalog-service, auction-service, commerce-service, notification-service in parallel
        Process catalogProc = launchServiceJar(repoRoot, "catalog-service", catalogPort, logDir, Map.ofEntries(
                Map.entry("CATALOG_DB_URL", schemaUrl(dbHost, dbPort, "catalog_svc")),
                Map.entry("CATALOG_FLYWAY_URL", schemaUrl(dbHost, dbPort, "catalog_svc")),
                Map.entry("CATALOG_DB_USER", "catalog_app"),
                Map.entry("CATALOG_DB_PASSWORD", "local_catalog_pw"),
                Map.entry("DB_MAX_POOL_SIZE", "2"),
                Map.entry("JWT_JWK_SET_URI", jwksUri),
                Map.entry("NEXUS_INTERNAL_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("INTERNAL_API_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("CATALOG_OUTBOX_RELAY_ENABLED", "false")
        ));

        Process auctionProc = launchServiceJar(repoRoot, "auction-service", auctionPort, logDir, Map.ofEntries(
                Map.entry("AUCTION_DB_URL", schemaUrl(dbHost, dbPort, "auction_svc") + "&stringtype=unspecified"),
                Map.entry("AUCTION_FLYWAY_URL", schemaUrl(dbHost, dbPort, "auction_svc")),
                Map.entry("AUCTION_DB_USER", "auction_app"),
                Map.entry("AUCTION_DB_PASSWORD", "local_auction_pw"),
                Map.entry("DB_MAX_POOL_SIZE", "2"),
                Map.entry("REDIS_HOST", redisHost),
                Map.entry("REDIS_PORT", redisPort),
                Map.entry("JWT_JWK_SET_URI", jwksUri),
                Map.entry("NEXUS_INTERNAL_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("CATALOG_SERVICE_URL", "http://127.0.0.1:" + catalogPort),
                Map.entry("COMMERCE_SERVICE_URL", "http://127.0.0.1:" + commercePort),
                Map.entry("NOTIFICATION_SERVICE_URL", "http://127.0.0.1:" + notificationPort),
                Map.entry("USER_SERVICE_URL", "http://127.0.0.1:" + userPort)
        ));

        Process commerceProc = launchServiceJar(repoRoot, "commerce-service", commercePort, logDir, Map.ofEntries(
                Map.entry("COMMERCE_DB_URL", schemaUrl(dbHost, dbPort, "commerce_svc")),
                Map.entry("COMMERCE_FLYWAY_URL", schemaUrl(dbHost, dbPort, "commerce_svc")),
                Map.entry("COMMERCE_DB_USER", "commerce_app"),
                Map.entry("COMMERCE_DB_PASSWORD", "local_commerce_pw"),
                Map.entry("DB_MAX_POOL_SIZE", "2"),
                Map.entry("REDIS_HOST", redisHost),
                Map.entry("REDIS_PORT", redisPort),
                Map.entry("JWT_JWK_SET_URI", jwksUri),
                Map.entry("INTERNAL_API_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("USER_SERVICE_URL", "http://127.0.0.1:" + userPort),
                Map.entry("CATALOG_SERVICE_URL", "http://127.0.0.1:" + catalogPort),
                Map.entry("AUCTION_SERVICE_URL", "http://127.0.0.1:" + auctionPort),
                Map.entry("NOTIFICATION_SERVICE_URL", "http://127.0.0.1:" + notificationPort),
                Map.entry("COMMERCE_OUTBOX_RELAY_ENABLED", "false")
        ));

        Process notifProc = launchServiceJar(repoRoot, "notification-service", notificationPort, logDir, Map.ofEntries(
                Map.entry("NOTIFICATION_DB_URL", schemaUrl(dbHost, dbPort, "notification_svc")),
                Map.entry("NOTIFICATION_FLYWAY_URL", schemaUrl(dbHost, dbPort, "notification_svc")),
                Map.entry("NOTIFICATION_DB_USER", "notification_app"),
                Map.entry("NOTIFICATION_DB_PASSWORD", "local_notification_pw"),
                Map.entry("NOTIFICATION_DB_MAX_POOL_SIZE", "2"),
                Map.entry("REDIS_HOST", redisHost),
                Map.entry("REDIS_PORT", redisPort),
                Map.entry("JWT_JWK_SET_URI", jwksUri),
                Map.entry("INTERNAL_API_TOKEN", RUNTIME_INTERNAL_TOKEN),
                Map.entry("USER_SERVICE_URL", "http://127.0.0.1:" + userPort),
                Map.entry("CATALOG_SERVICE_URL", "http://127.0.0.1:" + catalogPort),
                Map.entry("COMMERCE_SERVICE_URL", "http://127.0.0.1:" + commercePort),
                Map.entry("AUCTION_SERVICE_URL", "http://127.0.0.1:" + auctionPort),
                Map.entry("CHAT_S3_ENDPOINT", minioUrl),
                Map.entry("CHAT_S3_BUCKET", "nexus-chat-attachments"),
                Map.entry("CHAT_S3_ACCESS_KEY", "minioadmin"),
                Map.entry("CHAT_S3_SECRET_KEY", "minioadmin"),
                Map.entry("CHAT_S3_PATH_STYLE", "true"),
                Map.entry("CHAT_S3_AUTO_CREATE_BUCKET", "true"),
                Map.entry("CHAT_ATTACHMENT_SIGNING_SECRET", RUNTIME_ATTACHMENT_SECRET),
                Map.entry("CHAT_OUTBOX_POLL_DELAY_MS", "500"),
                Map.entry("CHAT_OUTBOX_FAST_PATH_ENABLED", "true")
        ));

        waitForHttpOk("http://127.0.0.1:" + catalogPort + "/actuator/health", 60, catalogProc, logDir.resolve("catalog-service.log"));
        waitForHttpOk("http://127.0.0.1:" + auctionPort + "/actuator/health", 60, auctionProc, logDir.resolve("auction-service.log"));
        waitForHttpOk("http://127.0.0.1:" + commercePort + "/actuator/health", 60, commerceProc, logDir.resolve("commerce-service.log"));
        waitForHttpOk("http://127.0.0.1:" + notificationPort + "/actuator/health", 60, notifProc, logDir.resolve("notification-service.log"));

        // 3. Start real Nginx API Gateway container mounting current workspace nginx.conf.template
        Testcontainers.exposeHostPorts(userPort, catalogPort, auctionPort, commercePort, notificationPort);
        gateway = new GenericContainer<>(DockerImageName.parse("infra-api-gateway:latest"))
                .withCopyFileToContainer(
                        MountableFile.forHostPath(repoRoot.resolve("infra/gateway/nginx.conf.template")),
                        "/etc/nginx/templates/default.conf.template")
                .withEnv("USER_SERVICE_URL", "http://host.testcontainers.internal:" + userPort)
                .withEnv("CATALOG_SERVICE_URL", "http://host.testcontainers.internal:" + catalogPort)
                .withEnv("COMMERCE_SERVICE_URL", "http://host.testcontainers.internal:" + commercePort)
                .withEnv("AUCTION_SERVICE_URL", "http://host.testcontainers.internal:" + auctionPort)
                .withEnv("NOTIFICATION_SERVICE_URL", "http://host.testcontainers.internal:" + notificationPort)
                .withEnv("FULFILLMENT_SERVICE_URL", "http://host.testcontainers.internal:1")
                .withExposedPorts(8080)
                .waitingFor(Wait.forHttp("/healthz").forStatusCode(200));
        gateway.start();

        gatewayBaseUrl = "http://" + gateway.getHost() + ":" + gateway.getMappedPort(8080);
        wsGatewayUrl = "ws://" + gateway.getHost() + ":" + gateway.getMappedPort(8080) + "/ws";
    }

    @AfterAll
    static void stopIsolatedEnvironment() {
        for (Process proc : SERVICE_PROCESSES) {
            if (proc != null && proc.isAlive()) {
                proc.descendants().forEach(ProcessHandle::destroyForcibly);
                proc.destroyForcibly();
            }
        }
        if (gateway != null) {
            gateway.stop();
        }
        if (minio != null) {
            minio.stop();
        }
        if (redis != null) {
            redis.stop();
        }
        if (postgres != null) {
            postgres.stop();
        }
    }

    @Test
    void fullMultiServiceRuntimeE2E_allTenBusinessAndSecurityWorkflowsThroughRealGateway() throws Exception {
        // Login seeded Root Admin via real User Service /api/v1/auth/login through Gateway
        String rootJwt = loginThroughGateway(ROOT_ADMIN_EMAIL, E2E_PASSWORD);

        // Create real Buyer, Seller, LeadAdmin, Mod1, Mod2, Outsider via Admin API on User Service
        UUID buyerId = adminCreateUser(rootJwt, "E2E Buyer", "buyer.e2e@nexus.local", "BUYER");
        UUID sellerId = adminCreateUser(rootJwt, "E2E Seller", "seller.e2e@nexus.local", "SELLER");
        UUID outsiderId = adminCreateUser(rootJwt, "E2E Outsider", "outsider.e2e@nexus.local", "BUYER");
        UUID leadAdminId = adminCreateUser(rootJwt, "Lead Admin", "lead.e2e@nexus.local", "ADMIN");
        UUID mod1Id = adminCreateUser(rootJwt, "Mod One", "mod1.e2e@nexus.local", "ADMIN");
        UUID mod2Id = adminCreateUser(rootJwt, "Mod Two", "mod2.e2e@nexus.local", "ADMIN");
        UUID unassignedAdminId = adminCreateUser(rootJwt, "Unassigned Admin", "unassigned.e2e@nexus.local", "ADMIN");

        // Link existing Catalog product & Auction lot in isolated Testcontainer DB to the newly created real Seller UUID,
        // and create a verified Dispute record DSP-E2E-1 with real Buyer/Seller UUIDs.
        String disputeCode = "DSP-E2E-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        UUID disputeId = UUID.randomUUID();
        try (Connection conn = DriverManager.getConnection(jdbcPostgresUrl, "postgres", "postgres")) {
            UUID storeCatId = UUID.fromString("38f6fc85-5060-4e71-bfec-7754443e1001");
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE catalog_svc.categories SET seller_id = ? WHERE id = ?")) {
                ps.setObject(1, sellerId);
                ps.setObject(2, storeCatId);
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE catalog_svc.products SET seller_id = ?, category_id = ? WHERE id = ?")) {
                ps.setObject(1, sellerId);
                ps.setObject(2, storeCatId);
                ps.setObject(3, PRODUCT_ID);
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE catalog_svc.product_category_memberships SET category_id = ? WHERE product_id = ?")) {
                ps.setObject(1, storeCatId);
                ps.setObject(2, PRODUCT_ID);
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE auction_svc.auctions SET seller_id = ? WHERE id = ?")) {
                ps.setObject(1, sellerId);
                ps.setObject(2, AUCTION_ID);
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO commerce_svc.dispute (dispute_id, dispute_code, buyer_id, buyer_name, seller_id, seller_name, item_title, reason_title, status) "
                            + "VALUES (?, ?, ?, 'E2E Buyer', ?, 'E2E Seller', 'Studio Reference Planar Headphones', 'Item damaged in transit', 'OPEN')")) {
                ps.setObject(1, disputeId);
                ps.setString(2, disputeCode);
                ps.setString(3, buyerId.toString());
                ps.setString(4, sellerId.toString());
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
        }

        // Obtain REAL RS256 JWTs via Gateway /api/v1/auth/login
        String buyerJwt = loginThroughGateway("buyer.e2e@nexus.local", E2E_PASSWORD);
        String sellerJwt = loginThroughGateway("seller.e2e@nexus.local", E2E_PASSWORD);
        String outsiderJwt = loginThroughGateway("outsider.e2e@nexus.local", E2E_PASSWORD);
        String leadJwt = loginThroughGateway("lead.e2e@nexus.local", E2E_PASSWORD);
        String mod1Jwt = loginThroughGateway("mod1.e2e@nexus.local", E2E_PASSWORD);
        String mod2Jwt = loginThroughGateway("mod2.e2e@nexus.local", E2E_PASSWORD);
        String unassignedJwt = loginThroughGateway("unassigned.e2e@nexus.local", E2E_PASSWORD);

        // Security perimeter: Gateway blocks /api/v1/internal/** with 403; direct services reject default/missing token
        HttpResponse<String> gwInternalBlock = get(gatewayBaseUrl + "/api/v1/internal/users/" + leadAdminId + "/authorization", rootJwt);
        assertThat(gwInternalBlock.statusCode()).isEqualTo(403);
        HttpResponse<String> directNoToken = get("http://127.0.0.1:" + commercePort + "/api/v1/internal/commerce/disputes/" + disputeCode, null);
        assertThat(directNoToken.statusCode()).isIn(401, 403);
        HttpResponse<String> chatAnon = postJson(gatewayBaseUrl + "/api/v1/chat/conversations", "{\"channelType\":\"COMMERCE\"}", null);
        assertThat(chatAnon.statusCode()).isEqualTo(401);

        // Connect REAL WebSocket STOMP sessions via Gateway (/api/v1/notifications/ws-ticket + ws://gateway/ws)
        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());

        BlockingQueue<Map<?, ?>> buyerMessages = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> buyerReadReceipts = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> sellerMessages = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> mod2Messages = new LinkedBlockingQueue<>();

        StompSession buyerWs = connectWsThroughGateway(stompClient, buyerJwt);
        StompSession sellerWs = connectWsThroughGateway(stompClient, sellerJwt);
        StompSession mod2Ws = connectWsThroughGateway(stompClient, mod2Jwt);

        try {
            subscribeMapQueue(buyerWs, "/user/queue/chat.messages", buyerMessages);
            subscribeMapQueue(buyerWs, "/user/queue/chat.read", buyerReadReceipts);
            subscribeMapQueue(sellerWs, "/user/queue/chat.messages", sellerMessages);
            subscribeMapQueue(mod2Ws, "/user/queue/chat.messages", mod2Messages);

            // =========================================================================
            // FLOW 1 & FLOW 7: COMMERCE CHAT + Catalog Snapshot + Read Receipt + Admin Denial
            // =========================================================================
            HttpResponse<String> openCommerce = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of(
                            "channelType", "COMMERCE",
                            "targetSellerId", sellerId,
                            "attachedItem", Map.of("itemType", "PRODUCT", "itemId", PRODUCT_ID))),
                    buyerJwt);
            assertThat(openCommerce.statusCode()).as("openCommerce body=%s", openCommerce.body()).isEqualTo(201);
            String commerceConvId = MAPPER.readTree(openCommerce.body()).path("data").path("conversationId").asText();

            HttpResponse<String> sendCommerce1 = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + commerceConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "TEXT",
                            "content", "Hello seller, is this headphone in stock?",
                            "clientMessageId", "flow1-b1")),
                    buyerJwt);
            assertThat(sendCommerce1.statusCode()).isEqualTo(201);
            String msgFlow1Id = MAPPER.readTree(sendCommerce1.body()).path("data").path("messageId").asText();

            Map<?, ?> sellerGotFlow1 = sellerMessages.poll(8, TimeUnit.SECONDS);
            assertThat(sellerGotFlow1).isNotNull();
            assertThat(sellerGotFlow1.get("messageId")).isEqualTo(msgFlow1Id);
            assertThat(sellerGotFlow1.get("content")).isEqualTo("Hello seller, is this headphone in stock?");
            buyerMessages.poll(5, TimeUnit.SECONDS); // buyer echo

            // Seller replies -> Buyer receives STOMP & unread_count == 1
            HttpResponse<String> sellerReply = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + commerceConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "TEXT",
                            "content", "Yes, available and ready to ship!",
                            "clientMessageId", "flow1-s1")),
                    sellerJwt);
            assertThat(sellerReply.statusCode()).isEqualTo(201);
            String replyMsgId = MAPPER.readTree(sellerReply.body()).path("data").path("messageId").asText();
            Map<?, ?> buyerGotReply = buyerMessages.poll(8, TimeUnit.SECONDS);
            assertThat(buyerGotReply).isNotNull();
            assertThat(buyerGotReply.get("messageId")).isEqualTo(replyMsgId);
            sellerMessages.poll(5, TimeUnit.SECONDS);

            // Buyer unreadCount == 1 before PATCH /read
            HttpResponse<String> buyerInboxBefore = get(gatewayBaseUrl + "/api/v1/chat/conversations?channelType=COMMERCE", buyerJwt);
            assertThat(buyerInboxBefore.statusCode()).isEqualTo(200);
            assertThat(MAPPER.readTree(buyerInboxBefore.body()).path("data").path("items").get(0).path("unreadCount").asInt())
                    .isEqualTo(1);

            // Buyer marks read -> Seller gets /user/queue/chat.read or Buyer readCount drops to 0
            HttpResponse<String> buyerReadResp = patchJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + commerceConvId + "/read",
                    MAPPER.writeValueAsString(Map.of("lastReadMessageId", replyMsgId)),
                    buyerJwt);
            assertThat(buyerReadResp.statusCode()).isEqualTo(200);
            assertThat(MAPPER.readTree(buyerReadResp.body()).path("data").path("unreadCount").asInt()).isZero();
            Map<?, ?> buyerOwnReadEcho = buyerReadReceipts.poll(8, TimeUnit.SECONDS);
            assertThat(buyerOwnReadEcho).isNotNull();
            assertThat(buyerOwnReadEcho.get("userId")).isEqualTo(buyerId.toString());

            // Seller read marks Buyer message -> Buyer receives real /user/queue/chat.read frame for Seller!
            HttpResponse<String> sellerReadResp = patchJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + commerceConvId + "/read",
                    MAPPER.writeValueAsString(Map.of("lastReadMessageId", msgFlow1Id)),
                    sellerJwt);
            assertThat(sellerReadResp.statusCode()).isEqualTo(200);
            Map<?, ?> readReceiptFrame = buyerReadReceipts.poll(8, TimeUnit.SECONDS);
            assertThat(readReceiptFrame).isNotNull();
            assertThat(readReceiptFrame.get("eventType")).isEqualTo("CHAT_CONVERSATION_READ");
            assertThat(readReceiptFrame.get("userId")).isEqualTo(sellerId.toString());

            // Admin is ALWAYS denied on COMMERCE/AUCTION
            assertThat(get(gatewayBaseUrl + "/api/v1/chat/conversations/" + commerceConvId + "/messages", rootJwt).statusCode())
                    .isEqualTo(403);

            // =========================================================================
            // FLOW 2: AUCTION CHAT + Real Auction Snapshot Sharing
            // =========================================================================
            HttpResponse<String> openAuction = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of(
                            "channelType", "AUCTION",
                            "targetSellerId", sellerId,
                            "attachedItem", Map.of("itemType", "AUCTION", "itemId", AUCTION_ID))),
                    buyerJwt);
            assertThat(openAuction.statusCode()).isEqualTo(201);
            String auctionConvId = MAPPER.readTree(openAuction.body()).path("data").path("conversationId").asText();

            HttpResponse<String> auctionItems = get(gatewayBaseUrl + "/api/v1/chat/conversations/" + auctionConvId + "/items", buyerJwt);
            assertThat(auctionItems.statusCode()).isEqualTo(200);
            assertThat(auctionItems.body()).contains("Rolex Cosmograph Daytona");

            HttpResponse<String> auctionMsg = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + auctionConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "ITEM_SHARE",
                            "content", "Is box and papers included in this Rolex lot?",
                            "attachedItem", Map.of("itemType", "AUCTION", "itemId", AUCTION_ID),
                            "clientMessageId", "flow2-a1")),
                    buyerJwt);
            assertThat(auctionMsg.statusCode()).isEqualTo(201);
            assertThat(sellerMessages.poll(8, TimeUnit.SECONDS)).isNotNull();
            buyerMessages.poll(5, TimeUnit.SECONDS);

            // =========================================================================
            // FLOW 3: COMPLAINT Baseline, Legacy 422 Fail-Closed & Unassigned Admin 403
            // =========================================================================
            HttpResponse<String> legacyFail = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-8821")),
                    buyerJwt);
            assertThat(legacyFail.statusCode()).isEqualTo(422);

            HttpResponse<String> openComplaint = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", disputeCode)),
                    buyerJwt);
            assertThat(openComplaint.statusCode()).isEqualTo(201);
            String complaintConvId = MAPPER.readTree(openComplaint.body()).path("data").path("conversationId").asText();

            // Pre-join evidence message BEFORE any admin is assigned
            HttpResponse<String> preJoinEvidence = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "TEXT",
                            "content", "Pre-join dispute evidence text",
                            "clientMessageId", "flow3-pre")),
                    buyerJwt);
            assertThat(preJoinEvidence.statusCode()).isEqualTo(201);
            sellerMessages.poll(5, TimeUnit.SECONDS);
            buyerMessages.poll(5, TimeUnit.SECONDS);

            // Unassigned Admin & Outsider Buyer & RootAdmin (has DISPUTE_ASSIGN but NOT assigned to DSP-E2E-1) -> 403!
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", disputeCode)), unassignedJwt).statusCode())
                    .isEqualTo(403);
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", disputeCode)), rootJwt).statusCode())
                    .isEqualTo(403);
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", disputeCode)), outsiderJwt).statusCode())
                    .isEqualTo(403);

            // =========================================================================
            // FLOW 4 & FLOW 6: Grant DISPUTE_ASSIGN -> Assign Mod1/Mod2 -> API 7 Join -> Private MinIO Upload/Download
            // =========================================================================
            // Root Admin (USER_PERMISSION_MANAGE) grants DISPUTE_ASSIGN to LeadAdmin in User Service
            HttpResponse<String> grantPerm = postJson(
                    gatewayBaseUrl + "/api/v1/admin/users/" + leadAdminId + "/permissions/dispute-assign",
                    MAPPER.writeValueAsString(Map.of("reason", "E2E Dispute Lead")),
                    rootJwt);
            assertThat(grantPerm.statusCode()).isEqualTo(201);

            // Self-assign prevented (400); non-DISPUTE_ASSIGN admin prevented (403)
            assertThat(postJson(gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments",
                    MAPPER.writeValueAsString(Map.of("adminId", leadAdminId, "assignmentRole", "ADMIN", "reason", "Self")),
                    leadJwt).statusCode()).isEqualTo(400);
            assertThat(postJson(gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments",
                    MAPPER.writeValueAsString(Map.of("adminId", mod1Id, "assignmentRole", "ADMIN", "reason", "Unauthorized")),
                    mod1Jwt).statusCode()).isEqualTo(403);

            // LeadAdmin assigns Mod1 (MODERATOR) & Mod2 (MODERATOR) in Commerce Service
            HttpResponse<String> assignMod1 = postJson(
                    gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments",
                    MAPPER.writeValueAsString(Map.of("adminId", mod1Id, "assignmentRole", "MODERATOR", "reason", "Primary Mod")),
                    leadJwt);
            assertThat(assignMod1.statusCode()).isEqualTo(201);
            HttpResponse<String> assignMod2 = postJson(
                    gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments",
                    MAPPER.writeValueAsString(Map.of("adminId", mod2Id, "assignmentRole", "MODERATOR", "reason", "Backup Mod")),
                    leadJwt);
            assertThat(assignMod2.statusCode()).isEqualTo(201);
            String mod2AssignmentId = MAPPER.readTree(assignMod2.body()).path("data").path("assignmentId").asText();

            // RootAdmin (has DISPUTE_ASSIGN, NOT assigned to DSP-E2E-1) CANNOT call API 7 -> 403
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/participants",
                    MAPPER.writeValueAsString(Map.of("userId", mod2Id, "role", "MODERATOR")), rootJwt).statusCode())
                    .isEqualTo(403);

            // Assigned Mod1 opens COMPLAINT via API 1 (200), then adds assigned Mod2 via API 7 (attempting payload role=ADMIN -> synced MODERATOR!)
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations",
                    MAPPER.writeValueAsString(Map.of("channelType", "COMPLAINT", "disputeId", disputeCode)), mod1Jwt).statusCode())
                    .isEqualTo(200);
            HttpResponse<String> api7AddMod2 = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/participants",
                    MAPPER.writeValueAsString(Map.of("userId", mod2Id, "role", "ADMIN")),
                    mod1Jwt);
            assertThat(api7AddMod2.statusCode()).isEqualTo(200);
            JsonNode mod2JoinJson = MAPPER.readTree(api7AddMod2.body()).path("data");
            assertThat(mod2JoinJson.path("role").asText()).isEqualTo("MODERATOR");
            assertThat(mod2JoinJson.path("unreadCount").asInt()).isZero();

            // Consume SYSTEM STOMP frames delivered to Buyer & Mod2
            assertThat(buyerMessages.poll(8, TimeUnit.SECONDS)).isNotNull();
            Map<?, ?> mod2SysFrame = mod2Messages.poll(8, TimeUnit.SECONDS);
            assertThat(mod2SysFrame).isNotNull();
            assertThat(mod2SysFrame.get("messageType")).isEqualTo("SYSTEM");

            // Newly joined Mod2 reads pre-join history via REST -> sees pre-join message!
            HttpResponse<String> mod2History = get(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages", mod2Jwt);
            assertThat(mod2History.statusCode()).isEqualTo(200);
            assertThat(mod2History.body()).contains("Pre-join dispute evidence text");

            // FLOW 6: Buyer uploads private PNG to MinIO -> sends IMAGE -> Mod2 downloads -> direct MinIO public access returns 403!
            JsonNode uploadedAttachment = uploadValidPngThroughGateway(complaintConvId, buyerJwt);
            String attachmentToken = uploadedAttachment.get(0).path("attachmentToken").asText();
            String mediaId = uploadedAttachment.get(0).path("mediaId").asText();

            HttpResponse<String> sendImageMsg = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "IMAGE",
                            "content", "Evidence photo from MinIO",
                            "attachments", List.of(Map.of("attachmentToken", attachmentToken)),
                            "clientMessageId", "flow6-img1")),
                    buyerJwt);
            assertThat(sendImageMsg.statusCode()).isEqualTo(201);
            JsonNode sentImageData = MAPPER.readTree(sendImageMsg.body()).path("data");
            JsonNode persistedAttJson = sentImageData.path("attachments").get(0);
            assertThat(persistedAttJson.has("mediaId")).isFalse();
            assertThat(sendImageMsg.body()).doesNotContain(mediaId);
            String attachmentId = persistedAttJson.path("attachmentId").asText();

            // Mod2 receives WS frame (which omits mediaId!), downloads via authenticated backend endpoint -> bytes match PNG
            Map<?, ?> mod2ImgWs = mod2Messages.poll(8, TimeUnit.SECONDS);
            assertThat(mod2ImgWs).isNotNull();
            @SuppressWarnings("unchecked")
            List<Map<?, ?>> wsAtts = (List<Map<?, ?>>) mod2ImgWs.get("attachments");
            assertThat(wsAtts).hasSize(1);
            assertThat(wsAtts.get(0).containsKey("mediaId")).isFalse();

            HttpResponse<byte[]> downloadResp = getBytes(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/attachments/" + attachmentId + "/download",
                    mod2Jwt);
            assertThat(downloadResp.statusCode()).isEqualTo(200);
            assertThat(downloadResp.body()).isEqualTo(VALID_PNG_BYTES);

            // Direct unauthenticated request to MinIO private bucket MUST fail (403 Forbidden)!
            HttpResponse<byte[]> directMinioResp = getBytes(
                    "http://" + minio.getHost() + ":" + minio.getMappedPort(9000) + "/nexus-chat-attachments/" + mediaId,
                    null);
            assertThat(directMinioResp.statusCode()).isEqualTo(403);

            // =========================================================================
            // FLOW 5: Revocation in Commerce -> Old JWT & Open WS Session Blocked Immediately
            // =========================================================================
            HttpResponse<String> revokeMod2 = delete(
                    gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments/" + mod2AssignmentId + "?reason=ShiftOver",
                    leadJwt);
            assertThat(revokeMod2.statusCode()).isEqualTo(200);

            assertThat(get(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages", mod2Jwt).statusCode())
                    .isEqualTo(403);
            assertThat(postJson(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of("messageType", "TEXT", "content", "Should fail", "clientMessageId", "revoked-send")),
                    mod2Jwt).statusCode()).isEqualTo(403);
            assertThat(getBytes(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/attachments/" + attachmentId + "/download",
                    mod2Jwt).statusCode()).isEqualTo(403);

            // Buyer sends new message while Mod2 still holds OPEN WebSocket session -> Mod2 MUST receive ZERO frames!
            mod2Messages.clear();
            HttpResponse<String> postRevokeMsg = postJson(
                    gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    MAPPER.writeValueAsString(Map.of(
                            "messageType", "TEXT",
                            "content", "Confidential message after Mod2 revoked",
                            "clientMessageId", "flow5-secret")),
                    buyerJwt);
            assertThat(postRevokeMsg.statusCode()).isEqualTo(201);
            assertThat(mod2Messages.poll(1500, TimeUnit.MILLISECONDS)).isNull();

            // =========================================================================
            // FLOW 8 & FLOW 9: Outbox All PUBLISHED + Reconnect & Ticket Single-Use Replay Block
            // =========================================================================
            try (Connection conn = DriverManager.getConnection(jdbcPostgresUrl, "postgres", "postgres");
                 PreparedStatement ps = conn.prepareStatement(
                         "SELECT COUNT(*) FROM notification_svc.chat_outbox_events WHERE status <> 'PUBLISHED'")) {
                // Allow fast-path/relay up to 3s for any in-flight event ack
                int nonPublished = 1;
                for (int i = 0; i < 15; i++) {
                    try (ResultSet rs = ps.executeQuery()) {
                        rs.next();
                        nonPublished = rs.getInt(1);
                    }
                    if (nonPublished == 0) {
                        break;
                    }
                    Thread.sleep(200);
                }
                assertThat(nonPublished).isZero();
            }

            // FLOW 9: Disconnect, verify single-use ws-ticket replay fails, reconnect with fresh ticket & recover via REST GET /messages
            buyerWs.disconnect();
            String singleUseTicket = requestWsTicketThroughGateway(buyerJwt);
            StompSession oneShotSession = connectWsWithTicket(stompClient, singleUseTicket);
            assertThat(oneShotSession.isConnected()).isTrue();
            oneShotSession.disconnect();

            // Reusing the exact same consumed ticket MUST fail!
            assertThatThrownBy(() -> connectWsWithTicket(stompClient, singleUseTicket))
                    .isInstanceOf(Exception.class);

            StompSession reconnectedBuyer = connectWsThroughGateway(stompClient, buyerJwt);
            assertThat(reconnectedBuyer.isConnected()).isTrue();
            reconnectedBuyer.disconnect();
            HttpResponse<String> restoredHistory = get(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages", buyerJwt);
            assertThat(restoredHistory.statusCode()).isEqualTo(200);
            assertThat(restoredHistory.body()).contains("Confidential message after Mod2 revoked");
            assertThat(restoredHistory.body()).doesNotContain(mediaId);

            // =========================================================================
            // FLOW 10: User Service Revokes DISPUTE_ASSIGN & Suspends Mod1 -> Old JWT Rejected Immediately
            // =========================================================================
            // Revoke DISPUTE_ASSIGN from LeadAdmin -> old LeadAdmin JWT can NO LONGER assign in Commerce (403)
            HttpResponse<String> revokePerm = delete(
                    gatewayBaseUrl + "/api/v1/admin/users/" + leadAdminId + "/permissions/dispute-assign?reason=AuditEnd",
                    rootJwt);
            assertThat(revokePerm.statusCode()).isEqualTo(200);
            assertThat(postJson(gatewayBaseUrl + "/api/v1/admin/disputes/" + disputeCode + "/assignments",
                    MAPPER.writeValueAsString(Map.of("adminId", unassignedAdminId, "assignmentRole", "ADMIN", "reason", "StaleJwt")),
                    leadJwt).statusCode()).isEqualTo(403);

            // Suspend Mod1 in User Service via real PUT /api/v1/admin/users/{id} -> old Mod1 JWT IMMEDIATELY loses COMPLAINT access (403)
            HttpResponse<String> suspendMod1 = putJson(
                    gatewayBaseUrl + "/api/v1/admin/users/" + mod1Id,
                    "{\"role\":\"ADMIN\",\"status\":\"SUSPENDED\"}",
                    rootJwt);
            assertThat(suspendMod1.statusCode()).isEqualTo(200);
            assertThat(get(gatewayBaseUrl + "/api/v1/chat/conversations/" + complaintConvId + "/messages", mod1Jwt).statusCode())
                    .isEqualTo(403);
        } finally {
            if (buyerWs.isConnected()) {
                buyerWs.disconnect();
            }
            if (sellerWs.isConnected()) {
                sellerWs.disconnect();
            }
            if (mod2Ws.isConnected()) {
                mod2Ws.disconnect();
            }
            stompClient.stop();
        }
    }

    private static Path locateRepoRoot() {
        Path cwd = Path.of("").toAbsolutePath();
        Path curr = cwd;
        while (curr != null) {
            if (Files.exists(curr.resolve("infra/db-init/00_local_override.sql"))
                    && Files.exists(curr.resolve("services/pom.xml"))) {
                return curr;
            }
            curr = curr.getParent();
        }
        throw new IllegalStateException("Could not locate repository root from " + cwd);
    }

    private static int allocateFreePort() throws IOException {
        try (ServerSocket socket = new ServerSocket(0)) {
            socket.setReuseAddress(true);
            return socket.getLocalPort();
        }
    }

    private static String schemaUrl(String host, String port, String schema) {
        return "jdbc:postgresql://" + host + ":" + port + "/postgres?sslmode=disable&currentSchema=" + schema + "&prepareThreshold=0";
    }

    private static Process launchServiceJar(
            Path repoRoot,
            String serviceName,
            int port,
            Path logDir,
            Map<String, String> envOverrides
    ) throws IOException {
        Path jarPath = repoRoot.resolve("services/" + serviceName + "/target/" + serviceName + "-0.1.0-SNAPSHOT.jar");
        if (!Files.exists(jarPath)) {
            throw new IllegalStateException("Missing packaged JAR for E2E: " + jarPath);
        }
        List<String> cmd = List.of(
                Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-Xmx512m",
                "-Duser.timezone=UTC",
                "-Dserver.port=" + port,
                "-Dspring.config.import=",
                "-jar",
                jarPath.toString()
        );
        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.directory(repoRoot.resolve("services/" + serviceName).toFile());
        pb.environment().putAll(envOverrides);
        pb.redirectErrorStream(true);
        pb.redirectOutput(logDir.resolve(serviceName + ".log").toFile());
        Process proc = pb.start();
        SERVICE_PROCESSES.add(proc);
        return proc;
    }

    private static void waitForHttpOk(String url, int timeoutSeconds) throws Exception {
        waitForHttpOk(url, timeoutSeconds, null, null);
    }

    private static void waitForHttpOk(String url, int timeoutSeconds, Process proc, Path logFile) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(timeoutSeconds);
        Throwable lastErr = null;
        while (System.nanoTime() < deadline) {
            if (proc != null && !proc.isAlive()) {
                String tail = (logFile != null && Files.exists(logFile))
                        ? Files.readString(logFile, StandardCharsets.UTF_8)
                        : "<no log>";
                if (tail.length() > 2500) {
                    tail = tail.substring(tail.length() - 2500);
                }
                throw new IllegalStateException("Process exited early (" + proc.exitValue() + ") for " + url + ":\n" + tail);
            }
            try {
                HttpResponse<String> resp = get(url, null);
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    return;
                }
            } catch (Exception ex) {
                lastErr = ex;
            }
            Thread.sleep(500);
        }
        throw new IllegalStateException("Timed out waiting for " + url, lastErr);
    }

    private static String loginThroughGateway(String email, String password) throws Exception {
        HttpResponse<String> resp = postJson(
                gatewayBaseUrl + "/api/v1/auth/login",
                MAPPER.writeValueAsString(Map.of("identifier", email, "password", password)),
                null);
        assertThat(resp.statusCode()).as("Login response for %s: %s", email, resp.body()).isEqualTo(200);
        return MAPPER.readTree(resp.body()).path("data").path("accessToken").asText();
    }

    private static UUID adminCreateUser(String rootJwt, String fullName, String email, String role) throws Exception {
        HttpResponse<String> resp = postJson(
                gatewayBaseUrl + "/api/v1/admin/users",
                MAPPER.writeValueAsString(Map.of(
                        "full_name", fullName,
                        "email", email,
                        "password", E2E_PASSWORD,
                        "role", role,
                        "status", "ACTIVE")),
                rootJwt);
        assertThat(resp.statusCode()).as("Create user %s: %s", email, resp.body()).isEqualTo(201);
        return UUID.fromString(MAPPER.readTree(resp.body()).path("data").path("id").asText());
    }

    private static JsonNode uploadValidPngThroughGateway(String conversationId, String bearerJwt) {
        RestTemplate rt = new RestTemplate(new JdkClientHttpRequestFactory());
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(bearerJwt);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);

        ByteArrayResource pngResource = new ByteArrayResource(VALID_PNG_BYTES) {
            @Override
            public String getFilename() {
                return "evidence.png";
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("files", pngResource);

        ResponseEntity<JsonNode> resp = rt.exchange(
                gatewayBaseUrl + "/api/v1/chat/conversations/" + conversationId + "/attachments",
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                JsonNode.class);
        assertThat(resp.getStatusCode().value()).isEqualTo(201);
        return resp.getBody().path("data");
    }

    private static StompSession connectWsThroughGateway(WebSocketStompClient client, String bearerJwt) throws Exception {
        String ticket = requestWsTicketThroughGateway(bearerJwt);
        return connectWsWithTicket(client, ticket);
    }

    private static String requestWsTicketThroughGateway(String bearerJwt) throws Exception {
        HttpResponse<String> ticketResp = postJson(gatewayBaseUrl + "/api/v1/notifications/ws-ticket", "", bearerJwt);
        assertThat(ticketResp.statusCode()).isEqualTo(200);
        JsonNode root = MAPPER.readTree(ticketResp.body());
        String ticket = root.hasNonNull("ticket") ? root.get("ticket").asText() : root.path("data").path("ticket").asText();
        assertThat(ticket).isNotBlank();
        return ticket;
    }

    private static StompSession connectWsWithTicket(WebSocketStompClient client, String ticket) throws Exception {
        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add("Authorization", "Bearer " + ticket);
        return client.connectAsync(
                wsGatewayUrl,
                new WebSocketHttpHeaders(),
                connectHeaders,
                new StompSessionHandlerAdapter() {}
        ).get(8, TimeUnit.SECONDS);
    }

    private static void subscribeMapQueue(StompSession session, String destination, BlockingQueue<Map<?, ?>> sink) {
        session.subscribe(destination, new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return Map.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                if (payload instanceof Map<?, ?> map) {
                    sink.offer(map);
                }
            }
        });
    }

    private static HttpResponse<String> get(String url, String bearerJwt) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).GET();
        if (bearerJwt != null) {
            b.header("Authorization", "Bearer " + bearerJwt);
        }
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<byte[]> getBytes(String url, String bearerJwt) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).GET();
        if (bearerJwt != null) {
            b.header("Authorization", "Bearer " + bearerJwt);
        }
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    private static HttpResponse<String> postJson(String url, String jsonBody, String bearerJwt) throws Exception {
        return sendJson("POST", url, jsonBody, bearerJwt);
    }

    private static HttpResponse<String> patchJson(String url, String jsonBody, String bearerJwt) throws Exception {
        return sendJson("PATCH", url, jsonBody, bearerJwt);
    }

    private static HttpResponse<String> putJson(String url, String jsonBody, String bearerJwt) throws Exception {
        return sendJson("PUT", url, jsonBody, bearerJwt);
    }

    private static HttpResponse<String> delete(String url, String bearerJwt) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).DELETE();
        if (bearerJwt != null) {
            b.header("Authorization", "Bearer " + bearerJwt);
        }
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> sendJson(String method, String url, String jsonBody, String bearerJwt) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .header("Content-Type", "application/json")
                .method(method, HttpRequest.BodyPublishers.ofString(jsonBody != null ? jsonBody : ""));
        if (bearerJwt != null) {
            b.header("Authorization", "Bearer " + bearerJwt);
        }
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }
}
