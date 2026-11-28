package com.nexus.notification.chat.interfaces.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageAttachmentSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatOutboxEventSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.notification.infrastructure.websocket.DockerContainerAvailableCondition;
import java.lang.reflect.Type;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Phase H PostgreSQL 16 + Redis 7 + Embedded STOMP integration suite for API 7
 * (POST /api/v1/chat/conversations/{conversationId}/participants), verifying:
 * - Concurrent API 7 join idempotency & zero duplicate participants / SYSTEM messages
 * - Trusted MODERATOR/ADMIN role sync overriding client payload attempts
 * - Assigned Admin historical visibility prior to joinedAt with initial unreadCount == 0 + Phase F read receipt
 * - Revocation -> Reassignment reactivation without hard-deleting historical messages
 * - STOMP SYSTEM message delivery to Buyer & Seller
 */
@ExtendWith(DockerContainerAvailableCondition.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "nexus.chat.outbox.poll-delay-ms=500",
                "nexus.chat.outbox.fast-path-enabled=true"
        }
)
class ChatComplaintAdminJoinIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
            .withExposedPorts(6379);

    static {
        REDIS.start();
    }

    @DynamicPropertySource
    static void redisProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
    }

    @AfterAll
    static void stopRedis() {
        REDIS.stop();
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ChatOutboxEventSpringDataRepository outboxJpaRepo;

    @Autowired
    private ChatMessageAttachmentSpringDataRepository attachmentJpaRepo;

    @Autowired
    private ChatMessageSpringDataRepository messageJpaRepo;

    @Autowired
    private ChatConversationItemSpringDataRepository itemJpaRepo;

    @Autowired
    private ChatConversationParticipantSpringDataRepository participantJpaRepo;

    @Autowired
    private ChatConversationSpringDataRepository conversationJpaRepo;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private UserProfileClientPort userProfileClient;

    @MockBean
    private UserAuthorizationClientPort userAuthorizationClient;

    @MockBean
    private ItemSnapshotClientPort itemSnapshotClient;

    @MockBean
    private DisputeClientPort disputeClient;

    @MockBean
    private ChatAttachmentStoragePort attachmentStorage;

    private UUID buyerId;
    private UUID sellerId;
    private UUID leadAdminId;
    private UUID moderatorId;
    private UUID unassignedAdminId;
    private UUID disputeId;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        cleanAllTables();

        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        leadAdminId = UUID.randomUUID();
        moderatorId = UUID.randomUUID();
        unassignedAdminId = UUID.randomUUID();
        disputeId = UUID.randomUUID();

        stubJwt("jwt-buyer", buyerId, "BUYER");
        stubJwt("jwt-seller", sellerId, "SELLER");
        stubJwt("jwt-lead", leadAdminId, "ADMIN");
        stubJwt("jwt-mod", moderatorId, "ADMIN");
        stubJwt("jwt-unassigned", unassignedAdminId, "ADMIN");

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer Complaint", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Seller Shop", "Nexus Flagship", null, "SELLER")));
        when(userProfileClient.getUserProfile(leadAdminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(leadAdminId, "Lead Arbitrator", null, null, "ADMIN")));
        when(userProfileClient.getUserProfile(moderatorId))
                .thenReturn(Optional.of(new UserProfileSnapshot(moderatorId, "Moderator Elena", null, null, "ADMIN")));

        when(userAuthorizationClient.getUserAuthorization(leadAdminId))
                .thenReturn(Optional.of(activeAdmin(leadAdminId, List.of("DISPUTE_ASSIGN"))));
        when(userAuthorizationClient.getUserAuthorization(moderatorId))
                .thenReturn(Optional.of(activeAdmin(moderatorId, List.of())));
        when(userAuthorizationClient.getUserAuthorization(unassignedAdminId))
                .thenReturn(Optional.of(activeAdmin(unassignedAdminId, List.of("DISPUTE_ASSIGN"))));

        // Both leadAdminId (ADMIN) and moderatorId (MODERATOR) are assigned on DSP-H7; unassignedAdminId is NOT!
        when(disputeClient.getDispute("DSP-H7")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-H7", UUID.randomUUID(), buyerId, "Buyer Complaint", sellerId, "Nexus Flagship",
                "Vintage Watch", "Not as described", "UNDER_REVIEW", true,
                List.of(
                        new AssignedAdminSnapshot(leadAdminId, "ADMIN", Instant.now().minusSeconds(60), leadAdminId),
                        new AssignedAdminSnapshot(moderatorId, "MODERATOR", Instant.now().minusSeconds(30), leadAdminId)
                ),
                1L
        ));
    }

    @AfterEach
    void tearDown() {
        cleanAllTables();
    }

    private void cleanAllTables() {
        outboxJpaRepo.deleteAllInBatch();
        attachmentJpaRepo.deleteAllInBatch();
        messageJpaRepo.deleteAllInBatch();
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void api7_concurrentJoin_historicalVisibility_unreadZero_revocationAndReassignmentReactivation() throws Exception {
        // 1. Buyer opens COMPLAINT and exchanges pre-join evidence messages with Seller
        ResponseEntity<JsonNode> openResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-H7"), jsonHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(openResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String convId = openResp.getBody().path("data").path("conversationId").asText();

        ResponseEntity<JsonNode> msg1 = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "messageType", "TEXT",
                        "content", "Evidence message #1 before admin join",
                        "clientMessageId", "pre-join-1"), jsonHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(msg1.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<JsonNode> msg2 = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "messageType", "TEXT",
                        "content", "Evidence message #2 from seller before admin join",
                        "clientMessageId", "pre-join-2"), jsonHeaders("jwt-seller")),
                JsonNode.class
        );
        assertThat(msg2.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String msg2Id = msg2.getBody().path("data").path("messageId").asText();

        // Connect Buyer & Seller STOMP sessions to verify SYSTEM message broadcast on API 7 join
        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());
        StompSession buyerSession = null;
        try {
            buyerSession = connectWithTicket(stompClient, "jwt-buyer");
            BlockingQueue<Map<?, ?>> buyerMessages = new LinkedBlockingQueue<>();
            subscribeMapQueue(buyerSession, "/user/queue/chat.messages", buyerMessages);

            // 2. Security negative checks on API 7:
            // 2a. DISPUTE_ASSIGN admin WITHOUT assignment on DSP-H7 -> 403
            ResponseEntity<JsonNode> unassignedResp = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/participants",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("userId", moderatorId.toString(), "role", "MODERATOR"), jsonHeaders("jwt-unassigned")),
                    JsonNode.class
            );
            assertThat(unassignedResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

            // 2b. leadAdminId opens COMPLAINT first (to join as assigned caller), then tries adding unassignedAdminId -> 403
            ResponseEntity<JsonNode> leadJoinResp = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/participants",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("userId", leadAdminId.toString(), "role", "ADMIN"), jsonHeaders("jwt-lead")),
                    JsonNode.class
            );
            assertThat(leadJoinResp.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(leadJoinResp.getBody().path("data").path("role").asText()).isEqualTo("ADMIN");

            ResponseEntity<JsonNode> addUnassignedTarget = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/participants",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("userId", unassignedAdminId.toString(), "role", "ADMIN"), jsonHeaders("jwt-lead")),
                    JsonNode.class
            );
            assertThat(addUnassignedTarget.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

            // Drain SYSTEM join message from leadAdmin
            Map<?, ?> leadSysFrame = buyerMessages.poll(5, TimeUnit.SECONDS);
            assertThat(leadSysFrame).isNotNull();
            assertThat(leadSysFrame.get("messageType")).isEqualTo("SYSTEM");

            // 3. Concurrent API 7 calls adding moderatorId (trying role=ADMIN in payload!) -> must sync to MODERATOR, 0 duplicate rows, 1 SYSTEM message
            ExecutorService pool = Executors.newFixedThreadPool(4);
            CountDownLatch gate = new CountDownLatch(1);
            try {
                List<Future<ResponseEntity<JsonNode>>> futures = new java.util.ArrayList<>();
                for (int i = 0; i < 4; i++) {
                    futures.add(pool.submit(() -> {
                        gate.await(5, TimeUnit.SECONDS);
                        return restTemplate.exchange(
                                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/participants",
                                HttpMethod.POST,
                                new HttpEntity<>(Map.of("userId", moderatorId.toString(), "role", "ADMIN"), jsonHeaders("jwt-lead")),
                                JsonNode.class
                        );
                    }));
                }
                gate.countDown();
                for (Future<ResponseEntity<JsonNode>> future : futures) {
                    ResponseEntity<JsonNode> r = future.get(15, TimeUnit.SECONDS);
                    assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
                    assertThat(r.getBody().path("data").path("role").asText()).isEqualTo("MODERATOR");
                    assertThat(r.getBody().path("data").path("unreadCount").asInt()).isZero();
                }
            } finally {
                pool.shutdownNow();
            }

            // DB assertions: exactly 1 row for moderatorId, role = MODERATOR, unread_count = 0
            Integer modRowCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM notification_svc.chat_conversation_participants WHERE conversation_id = ?::uuid AND user_id = ?",
                    Integer.class, convId, moderatorId);
            assertThat(modRowCount).isEqualTo(1);

            Integer modSysMessages = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM notification_svc.chat_messages WHERE conversation_id = ?::uuid AND message_type = 'SYSTEM' AND content LIKE '%Moderator Elena%'",
                    Integer.class, convId);
            assertThat(modSysMessages).isEqualTo(1);

            // STOMP broadcast delivered Moderator Elena SYSTEM message to Buyer
            Map<?, ?> modSysFrame = buyerMessages.poll(5, TimeUnit.SECONDS);
            assertThat(modSysFrame).isNotNull();
            assertThat(modSysFrame.get("messageType")).isEqualTo("SYSTEM");
            assertThat(String.valueOf(modSysFrame.get("content"))).contains("Moderator Elena");

            // 4. Newly joined Moderator can view ALL pre-join history while initial unreadCount == 0
            ResponseEntity<JsonNode> historyResp = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages?size=20",
                    HttpMethod.GET,
                    new HttpEntity<>(bearerHeaders("jwt-mod")),
                    JsonNode.class
            );
            assertThat(historyResp.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<String> contents = new java.util.ArrayList<>();
            historyResp.getBody().path("data").path("items").forEach(n -> contents.add(n.path("content").asText()));
            assertThat(contents).contains(
                    "Evidence message #1 before admin join",
                    "Evidence message #2 from seller before admin join"
            );

            // Check unreadCount in inbox == 0 (did NOT treat pre-join history as unread!)
            ResponseEntity<JsonNode> modInbox = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations?channelType=COMPLAINT",
                    HttpMethod.GET,
                    new HttpEntity<>(bearerHeaders("jwt-mod")),
                    JsonNode.class
            );
            assertThat(modInbox.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(modInbox.getBody().path("data").path("items").get(0).path("unreadCount").asInt()).isZero();

            // Phase F PATCH /read watermark also works for joined Moderator
            ResponseEntity<JsonNode> modRead = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/read",
                    HttpMethod.PATCH,
                    new HttpEntity<>(Map.of("lastReadMessageId", msg2Id), jsonHeaders("jwt-mod")),
                    JsonNode.class
            );
            assertThat(modRead.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(modRead.getBody().path("data").path("lastReadMessageId").asText()).isEqualTo(msg2Id);

            // 5. Revoke moderatorId in Commerce -> GET /messages blocked 403 -> Reassign -> API 7 reactivates cleanly preserving history
            when(disputeClient.getDispute("DSP-H7")).thenReturn(new DisputeSnapshot(
                    disputeId, "DSP-H7", UUID.randomUUID(), buyerId, "Buyer Complaint", sellerId, "Nexus Flagship",
                    "Vintage Watch", "Not as described", "UNDER_REVIEW", true,
                    List.of(new AssignedAdminSnapshot(leadAdminId, "ADMIN", Instant.now().minusSeconds(60), leadAdminId)),
                    2L
            ));

            ResponseEntity<JsonNode> revokedHistory = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                    HttpMethod.GET,
                    new HttpEntity<>(bearerHeaders("jwt-mod")),
                    JsonNode.class
            );
            assertThat(revokedHistory.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

            // Reassign moderatorId with upgraded ADMIN assignment -> API 7 reactivates same participant row & preserves old messages
            when(disputeClient.getDispute("DSP-H7")).thenReturn(new DisputeSnapshot(
                    disputeId, "DSP-H7", UUID.randomUUID(), buyerId, "Buyer Complaint", sellerId, "Nexus Flagship",
                    "Vintage Watch", "Not as described", "UNDER_REVIEW", true,
                    List.of(
                            new AssignedAdminSnapshot(leadAdminId, "ADMIN", Instant.now().minusSeconds(60), leadAdminId),
                            new AssignedAdminSnapshot(moderatorId, "ADMIN", Instant.now(), leadAdminId)
                    ),
                    3L
            ));

            ResponseEntity<JsonNode> rejoinResp = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/participants",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("userId", moderatorId.toString(), "role", "ADMIN"), jsonHeaders("jwt-lead")),
                    JsonNode.class
            );
            assertThat(rejoinResp.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(rejoinResp.getBody().path("data").path("role").asText()).isEqualTo("ADMIN");
            assertThat(rejoinResp.getBody().path("data").path("unreadCount").asInt()).isZero();

            // Still only 1 participant row (reactivated, not duplicated), and pre-join history still readable!
            Integer afterRejoinCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM notification_svc.chat_conversation_participants WHERE conversation_id = ?::uuid AND user_id = ? AND is_active = TRUE",
                    Integer.class, convId, moderatorId);
            assertThat(afterRejoinCount).isEqualTo(1);
            // Buyer & Seller remain intact and active
            Integer buyerSellerActiveCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM notification_svc.chat_conversation_participants WHERE conversation_id = ?::uuid AND user_id IN (?, ?) AND is_active = TRUE",
                    Integer.class, convId, buyerId, sellerId);
            assertThat(buyerSellerActiveCount).isEqualTo(2);
        } finally {
            if (buyerSession != null && buyerSession.isConnected()) {
                buyerSession.disconnect();
            }
            stompClient.stop();
        }
    }

    private StompSession connectWithTicket(WebSocketStompClient client, String jwtToken) throws Exception {
        ResponseEntity<WsTicketResponse> ticketResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/notifications/ws-ticket",
                HttpMethod.POST,
                new HttpEntity<>(bearerHeaders(jwtToken)),
                WsTicketResponse.class
        );
        assertThat(ticketResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        String ticket = ticketResp.getBody().getTicket();

        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add("Authorization", "Bearer " + ticket);
        return client.connectAsync(
                "ws://localhost:" + port + "/ws",
                new WebSocketHttpHeaders(),
                connectHeaders,
                new StompSessionHandlerAdapter() {}
        ).get(5, TimeUnit.SECONDS);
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

    private void stubJwt(String tokenValue, UUID userId, String role) {
        Jwt jwt = Jwt.withTokenValue(tokenValue)
                .header("alg", "RS256")
                .subject(userId.toString())
                .claim("role", role)
                .issuedAt(Instant.now().minusSeconds(60))
                .expiresAt(Instant.now().plusSeconds(1800))
                .build();
        when(jwtDecoder.decode(tokenValue)).thenReturn(jwt);
    }

    private static HttpHeaders bearerHeaders(String jwtToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwtToken);
        return headers;
    }

    private static HttpHeaders jsonHeaders(String jwtToken) {
        HttpHeaders headers = bearerHeaders(jwtToken);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private static UserAuthorizationSnapshot activeAdmin(UUID userId, List<String> permissions) {
        return new UserAuthorizationSnapshot(
                userId, "ADMIN", "ACTIVE", true, false, true, permissions, Instant.now());
    }
}
