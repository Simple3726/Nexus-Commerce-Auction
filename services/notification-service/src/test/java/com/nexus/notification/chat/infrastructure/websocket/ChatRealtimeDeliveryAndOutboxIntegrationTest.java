package com.nexus.notification.chat.infrastructure.websocket;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketPushPort;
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
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Full in-process E2E realtime STOMP integration test:
 * Embedded Tomcat WebSocket + Redis 7 ws-ticket container + PostgreSQL 16 container.
 * Verifies real WebSocket delivery via AFTER_COMMIT fast path for COMMERCE messages,
 * read receipts, existing /user/queue/notifications compatibility, and live revocation on an open Admin WS session.
 */
@ExtendWith(DockerContainerAvailableCondition.class)
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.task.scheduling.enabled=false",
                "nexus.chat.outbox.fast-path-enabled=true"
        }
)
class ChatRealtimeDeliveryAndOutboxIntegrationTest extends AbstractPostgresIntegrationTest {

    private static GenericContainer<?> redisContainer;

    @DynamicPropertySource
    static void registerRedisProperties(DynamicPropertyRegistry registry) {
        if (redisContainer == null) {
            redisContainer = new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
                    .withExposedPorts(6379);
            redisContainer.start();
        }
        registry.add("spring.data.redis.host", redisContainer::getHost);
        registry.add("spring.data.redis.port", () -> redisContainer.getMappedPort(6379));
    }

    @AfterAll
    static void stopRedis() {
        if (redisContainer != null) {
            redisContainer.stop();
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private WebSocketPushPort notificationPushPort;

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
    private UUID adminId;
    private UUID outsiderId;
    private UUID disputeId;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        cleanAllTables();
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        outsiderId = UUID.randomUUID();
        disputeId = UUID.randomUUID();

        stubJwt("jwt-buyer", buyerId, "BUYER");
        stubJwt("jwt-seller", sellerId, "SELLER");
        stubJwt("jwt-admin", adminId, "ADMIN");
        stubJwt("jwt-outsider", outsiderId, "BUYER");

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Realtime Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Realtime Seller", "Nexus Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Realtime Mod", null, null, "ADMIN")));
        when(userProfileClient.getUserProfile(outsiderId))
                .thenReturn(Optional.of(new UserProfileSnapshot(outsiderId, "Outsider", null, null, "BUYER")));

        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
        when(disputeClient.getDispute("DSP-STOMP-1")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-STOMP-1", UUID.randomUUID(), buyerId, "Realtime Buyer", sellerId, "Nexus Store",
                "Keyboard", "Damaged switch", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "MODERATOR", Instant.now(), UUID.randomUUID())), 1L));
    }

    @AfterEach
    void cleanAllTables() {
        outboxJpaRepo.deleteAllInBatch();
        attachmentJpaRepo.deleteAllInBatch();
        messageJpaRepo.deleteAllInBatch();
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void realtimeStompE2E_deliversMessagesAndReadReceiptsPreservesNotificationsAndBlocksRevokedAdminSession() throws Exception {
        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());

        BlockingQueue<Map<?, ?>> buyerMessages = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> sellerMessages = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> buyerReadReceipts = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> buyerNotifications = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> adminMessages = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> outsiderMessages = new LinkedBlockingQueue<>();

        StompSession buyerSession = connectWithTicket(stompClient, "jwt-buyer");
        StompSession sellerSession = connectWithTicket(stompClient, "jwt-seller");
        StompSession adminSession = connectWithTicket(stompClient, "jwt-admin");
        StompSession outsiderSession = connectWithTicket(stompClient, "jwt-outsider");

        try {
            subscribeMapQueue(buyerSession, "/user/queue/chat.messages", buyerMessages);
            subscribeMapQueue(buyerSession, "/user/queue/chat.read", buyerReadReceipts);
            subscribeMapQueue(buyerSession, "/user/queue/notifications", buyerNotifications);
            subscribeMapQueue(sellerSession, "/user/queue/chat.messages", sellerMessages);
            subscribeMapQueue(adminSession, "/user/queue/chat.messages", adminMessages);
            subscribeMapQueue(outsiderSession, "/user/queue/chat.messages", outsiderMessages);

            // Allow SimpleBroker SUBSCRIBE registration propagation
            Thread.sleep(200);

            // 1. Existing Notification push unaffected (/user/queue/notifications)
            notificationPushPort.pushToUser(buyerId, Map.of("title", "Bid Won"));
            Map<?, ?> notifFrame = buyerNotifications.poll(5, TimeUnit.SECONDS);
            assertThat(notifFrame).isNotNull();
            assertThat(notifFrame.get("title")).isEqualTo("Bid Won");

            // 2. COMMERCE message + read receipt E2E via AFTER_COMMIT fast path
            ResponseEntity<JsonNode> openCommerce = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("channelType", "COMMERCE", "targetSellerId", sellerId.toString()), jsonHeaders("jwt-buyer")),
                    JsonNode.class
            );
            assertThat(openCommerce.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            String commerceConvId = openCommerce.getBody().path("data").path("conversationId").asText();

            ResponseEntity<JsonNode> sendCommerce = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + commerceConvId + "/messages",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of(
                            "messageType", "TEXT",
                            "content", "Hi Shop, is this in stock?",
                            "clientMessageId", "stomp-msg-1"
                    ), jsonHeaders("jwt-buyer")),
                    JsonNode.class
            );
            assertThat(sendCommerce.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            String sentMsgId = sendCommerce.getBody().path("data").path("messageId").asText();

            Map<?, ?> sellerGotMsg = sellerMessages.poll(5, TimeUnit.SECONDS);
            Map<?, ?> buyerGotMsg = buyerMessages.poll(5, TimeUnit.SECONDS);
            assertThat(sellerGotMsg).isNotNull();
            assertThat(sellerGotMsg.get("messageId")).isEqualTo(sentMsgId);
            assertThat(sellerGotMsg.get("content")).isEqualTo("Hi Shop, is this in stock?");
            assertThat(buyerGotMsg).isNotNull();

            // Admin & Outsider NEVER receive private COMMERCE STOMP frames
            assertThat(adminMessages.poll(300, TimeUnit.MILLISECONDS)).isNull();
            assertThat(outsiderMessages.poll(300, TimeUnit.MILLISECONDS)).isNull();

            // Seller marks read -> Buyer receives /user/queue/chat.read
            ResponseEntity<JsonNode> readResp = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + commerceConvId + "/read",
                    HttpMethod.PATCH,
                    new HttpEntity<>(Map.of("lastReadMessageId", sentMsgId), jsonHeaders("jwt-seller")),
                    JsonNode.class
            );
            assertThat(readResp.getStatusCode()).isEqualTo(HttpStatus.OK);

            Map<?, ?> readFrame = buyerReadReceipts.poll(5, TimeUnit.SECONDS);
            assertThat(readFrame).isNotNull();
            assertThat(readFrame.get("eventType")).isEqualTo("CHAT_CONVERSATION_READ");
            assertThat(readFrame.get("userId")).isEqualTo(sellerId.toString());
            assertThat(readFrame.get("participantRole")).isEqualTo("SELLER");
            assertThat(readFrame.get("lastReadMessageId")).isEqualTo(sentMsgId);

            // 3. COMPLAINT live WebSocket delivery -> then REVOKE admin while SAME WebSocket session stays open!
            ResponseEntity<JsonNode> openComplaint = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-STOMP-1"), jsonHeaders("jwt-admin")),
                    JsonNode.class
            );
            assertThat(openComplaint.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            String complaintConvId = openComplaint.getBody().path("data").path("conversationId").asText();

            // Before revoke: assigned MODERATOR receives COMPLAINT message
            restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of(
                            "messageType", "TEXT",
                            "content", "Evidence before revoke",
                            "clientMessageId", "stomp-comp-1"
                    ), jsonHeaders("jwt-buyer")),
                    JsonNode.class
            );
            Map<?, ?> modGotBeforeRevoke = adminMessages.poll(5, TimeUnit.SECONDS);
            assertThat(modGotBeforeRevoke).isNotNull();
            assertThat(modGotBeforeRevoke.get("content")).isEqualTo("Evidence before revoke");

            // Drain seller/buyer queues before testing post-revocation
            sellerMessages.poll(5, TimeUnit.SECONDS);
            buyerMessages.poll(5, TimeUnit.SECONDS);

            // Revoke adminId in Commerce while adminId keeps the EXACT SAME open WS connection
            when(disputeClient.getDispute("DSP-STOMP-1")).thenReturn(new DisputeSnapshot(
                    disputeId, "DSP-STOMP-1", UUID.randomUUID(), buyerId, "Realtime Buyer", sellerId, "Nexus Store",
                    "Keyboard", "Damaged switch", "UNDER_REVIEW", true, List.of(), 2L));

            ResponseEntity<JsonNode> afterRevokeSend = restTemplate.exchange(
                    "http://localhost:" + port + "/api/v1/chat/conversations/" + complaintConvId + "/messages",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of(
                            "messageType", "TEXT",
                            "content", "Private info AFTER admin revoke",
                            "clientMessageId", "stomp-comp-2"
                    ), jsonHeaders("jwt-buyer")),
                    JsonNode.class
            );
            assertThat(afterRevokeSend.getStatusCode()).isEqualTo(HttpStatus.CREATED);

            // Seller STILL receives COMPLAINT frame; REVOKED Admin receives ZERO on old WS session!
            Map<?, ?> sellerGotAfterRevoke = sellerMessages.poll(5, TimeUnit.SECONDS);
            assertThat(sellerGotAfterRevoke).isNotNull();
            assertThat(sellerGotAfterRevoke.get("content")).isEqualTo("Private info AFTER admin revoke");
            assertThat(adminMessages.poll(600, TimeUnit.MILLISECONDS)).isNull();
        } finally {
            buyerSession.disconnect();
            sellerSession.disconnect();
            adminSession.disconnect();
            outsiderSession.disconnect();
            stompClient.stop();
        }
    }

    private StompSession connectWithTicket(WebSocketStompClient client, String jwtToken) throws Exception {
        ResponseEntity<WsTicketResponse> ticketResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/notifications/ws-ticket",
                HttpMethod.POST,
                new HttpEntity<>(bearerOnlyHeaders(jwtToken)),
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

    private void stubJwt(String token, UUID userId, String role) {
        when(jwtDecoder.decode(token)).thenReturn(Jwt.withTokenValue(token)
                .header("alg", "none")
                .subject(userId.toString())
                .claim("role", role)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build());
    }

    private HttpHeaders jsonHeaders(String jwt) {
        HttpHeaders headers = bearerOnlyHeaders(jwt);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private HttpHeaders bearerOnlyHeaders(String jwt) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        return headers;
    }
}
