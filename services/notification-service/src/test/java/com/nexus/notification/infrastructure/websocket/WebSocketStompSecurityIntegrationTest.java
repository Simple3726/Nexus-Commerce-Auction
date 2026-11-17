package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketPushPort;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.lang.reflect.Type;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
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
import org.springframework.web.socket.sockjs.client.SockJsClient;
import org.springframework.web.socket.sockjs.client.WebSocketTransport;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.Mockito.when;

@ExtendWith(DockerContainerAvailableCondition.class)
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.task.scheduling.enabled=false"
        }
)
class WebSocketStompSecurityIntegrationTest extends AbstractPostgresIntegrationTest {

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
    static void stopRedisContainer() {
        if (redisContainer != null) {
            redisContainer.stop();
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Autowired
    private WebSocketPushPort webSocketPushPort;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;

    private WebSocketStompClient rawStompClient;
    private WebSocketStompClient sockJsStompClient;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        stubJwt("token-buyer", buyerId, "BUYER");
        stubJwt("token-seller", sellerId, "SELLER");
        stubJwt("token-admin", adminId, "ADMIN");

        rawStompClient = new WebSocketStompClient(new StandardWebSocketClient());
        rawStompClient.setMessageConverter(new MappingJackson2MessageConverter());

        sockJsStompClient = new WebSocketStompClient(
                new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient()))));
        sockJsStompClient.setMessageConverter(new MappingJackson2MessageConverter());
    }

    private void stubJwt(String tokenValue, UUID userId, String role) {
        Jwt jwt = Jwt.withTokenValue(tokenValue)
                .header("alg", "none")
                .subject(userId.toString())
                .claim("role", role)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(jwtDecoder.decode(tokenValue)).thenReturn(jwt);
    }

    private String wsUrl() {
        return "ws://localhost:" + port + "/ws";
    }

    private String issueTicket(String bearerJwt) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(bearerJwt);
        ResponseEntity<WsTicketResponse> response = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/notifications/ws-ticket",
                HttpMethod.POST,
                new HttpEntity<>(headers),
                WsTicketResponse.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertNotNull(response.getBody().getTicket());
        return response.getBody().getTicket();
    }

    private StompSession connectSession(
            WebSocketStompClient client,
            StompHeaders connectHeaders,
            BlockingQueue<String> protocolErrors,
            CountDownLatch disconnectLatch) throws Exception {
        return client.connectAsync(wsUrl(), new WebSocketHttpHeaders(), connectHeaders, new StompSessionHandlerAdapter() {
            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                protocolErrors.offer(headers.getFirst("message") != null ? headers.getFirst("message") : "STOMP_ERROR");
            }

            @Override
            public void handleException(
                    StompSession session,
                    StompCommand command,
                    StompHeaders headers,
                    byte[] payload,
                    Throwable exception) {
                protocolErrors.offer(exception.getMessage() != null ? exception.getMessage() : "STOMP_EXCEPTION");
            }

            @Override
            public void handleTransportError(StompSession session, Throwable exception) {
                if (disconnectLatch != null) {
                    disconnectLatch.countDown();
                }
                protocolErrors.offer(exception.getMessage() != null ? exception.getMessage() : "TRANSPORT_ERROR");
            }
        }).get(5, TimeUnit.SECONDS);
    }

    private void assertConnectRejected(StompHeaders connectHeaders) throws Exception {
        BlockingQueue<String> errors = new LinkedBlockingQueue<>();
        CountDownLatch transportClosed = new CountDownLatch(1);
        CompletableFuture<StompSession> future = rawStompClient.connectAsync(
                wsUrl(),
                new WebSocketHttpHeaders(),
                connectHeaders,
                new StompSessionHandlerAdapter() {
                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        errors.offer(String.valueOf(headers.getFirst("message")));
                        transportClosed.countDown();
                    }

                    @Override
                    public void handleTransportError(StompSession session, Throwable exception) {
                        errors.offer(String.valueOf(exception.getMessage()));
                        transportClosed.countDown();
                    }
                });

        try {
            StompSession session = future.get(5, TimeUnit.SECONDS);
            // If TCP/WS handshake completed synchronously before STOMP ERROR arrived, verify immediate STOMP error/close
            assertTrue(transportClosed.await(5, TimeUnit.SECONDS) || !errors.isEmpty(),
                    "Expected STOMP ERROR or closed transport for rejected CONNECT");
            if (session.isConnected()) {
                fail("Rejected CONNECT must not stay connected");
            }
        } catch (Exception expectedFailure) {
            assertNotNull(expectedFailure);
        }
    }

    @Test
    void reg02_wsTicketEndpoint_requiresJwtAndIssuesSingleUseTicket() {
        ResponseEntity<String> unauthResponse = restTemplate.postForEntity(
                "http://localhost:" + port + "/api/v1/notifications/ws-ticket",
                null,
                String.class);
        assertEquals(HttpStatus.UNAUTHORIZED, unauthResponse.getStatusCode());

        String ticket = issueTicket("token-buyer");
        String storedValue = redisTemplate.opsForValue().get("ws:ticket:" + ticket);
        assertEquals(buyerId + ":BUYER", storedValue);
    }

    @Test
    void auth01_and_auth02_validTicketsShouldConnectViaBearerHeaderAndFallbackHeaderAndSockJs() throws Exception {
        String ticket1 = issueTicket("token-buyer");
        StompHeaders bearerHeaders = new StompHeaders();
        bearerHeaders.add("Authorization", "Bearer " + ticket1);
        StompSession rawSession = connectSession(rawStompClient, bearerHeaders, new LinkedBlockingQueue<>(), null);
        assertTrue(rawSession.isConnected());
        rawSession.disconnect();

        String ticket2 = issueTicket("token-seller");
        StompHeaders legacyHeaders = new StompHeaders();
        legacyHeaders.add("ticket", ticket2);
        StompSession sockJsSession = connectSession(sockJsStompClient, legacyHeaders, new LinkedBlockingQueue<>(), null);
        assertTrue(sockJsSession.isConnected());
        sockJsSession.disconnect();
    }

    @Test
    void auth03_to_auth07_unauthenticatedExpiredReusedJwtAndTamperedConnectsShouldBeRejected() throws Exception {
        // AUTH-03: missing ticket
        assertConnectRejected(new StompHeaders());

        // AUTH-04: expired ticket
        String expiredTicket = issueTicket("token-buyer");
        redisTemplate.expire("ws:ticket:" + expiredTicket, Duration.ofMillis(100));
        Thread.sleep(250);
        StompHeaders expiredHeaders = new StompHeaders();
        expiredHeaders.add("Authorization", "Bearer " + expiredTicket);
        assertConnectRejected(expiredHeaders);

        // AUTH-05: single-use replay rejection
        String singleUseTicket = issueTicket("token-buyer");
        StompHeaders firstHeaders = new StompHeaders();
        firstHeaders.add("Authorization", "Bearer " + singleUseTicket);
        StompSession firstSession = connectSession(rawStompClient, firstHeaders, new LinkedBlockingQueue<>(), null);
        assertTrue(firstSession.isConnected());
        firstSession.disconnect();

        StompHeaders replayHeaders = new StompHeaders();
        replayHeaders.add("Authorization", "Bearer " + singleUseTicket);
        assertConnectRejected(replayHeaders);

        // AUTH-06: raw JWT passed directly in STOMP CONNECT instead of ws-ticket
        StompHeaders jwtHeaders = new StompHeaders();
        jwtHeaders.add("Authorization", "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature");
        assertConnectRejected(jwtHeaders);

        // AUTH-07: spoofed identity headers without valid ticket
        StompHeaders spoofHeaders = new StompHeaders();
        spoofHeaders.add("user-id", adminId.toString());
        spoofHeaders.add("role", "ADMIN");
        assertConnectRejected(spoofHeaders);
    }

    @Test
    void sub01_and_sub02_adminTopicAllowedStrictlyForAdminAndRejectedForNonAdmin() throws Exception {
        // Connect ADMIN and subscribe to /topic/admin/notifications (SUB-02)
        BlockingQueue<Map<?, ?>> adminReceived = new LinkedBlockingQueue<>();
        BlockingQueue<String> adminErrors = new LinkedBlockingQueue<>();
        StompHeaders adminConnect = new StompHeaders();
        adminConnect.add("Authorization", "Bearer " + issueTicket("token-admin"));
        StompSession adminSession = connectSession(rawStompClient, adminConnect, adminErrors, null);
        adminSession.subscribe("/topic/admin/notifications", new MapFrameHandler(adminReceived));

        // Connect BUYER and attempt to subscribe to /topic/admin/notifications (SUB-01)
        BlockingQueue<Map<?, ?>> buyerReceived = new LinkedBlockingQueue<>();
        BlockingQueue<String> buyerErrors = new LinkedBlockingQueue<>();
        CountDownLatch buyerDisconnected = new CountDownLatch(1);
        StompHeaders buyerConnect = new StompHeaders();
        buyerConnect.add("Authorization", "Bearer " + issueTicket("token-buyer"));
        StompSession buyerSession = connectSession(rawStompClient, buyerConnect, buyerErrors, buyerDisconnected);
        buyerSession.subscribe("/topic/admin/notifications", new MapFrameHandler(buyerReceived));

        assertTrue(buyerDisconnected.await(5, TimeUnit.SECONDS) || !buyerErrors.isEmpty(),
                "Non-admin subscribe to /topic/admin/notifications must receive STOMP error / disconnect");

        Thread.sleep(200);
        webSocketPushPort.pushBroadcast("/topic/admin/notifications", Map.of("event", "DISPUTE_OPENED"));

        Map<?, ?> adminEvent = adminReceived.poll(5, TimeUnit.SECONDS);
        assertNotNull(adminEvent);
        assertEquals("DISPUTE_OPENED", adminEvent.get("event"));
        assertNull(buyerReceived.poll(300, TimeUnit.MILLISECONDS));

        adminSession.disconnect();
    }

    @Test
    void sub03_and_sub06_unauthorizedDestinationsShouldFail() throws Exception {
        for (String forbiddenDestination : List.of(
                "/user/" + sellerId + "/queue/notifications", // SUB-03
                "/topic/chat." + UUID.randomUUID(),          // SUB-06
                "/queue/chat.messages"                       // SUB-06
        )) {
            BlockingQueue<String> errors = new LinkedBlockingQueue<>();
            CountDownLatch disconnected = new CountDownLatch(1);
            StompHeaders connect = new StompHeaders();
            connect.add("Authorization", "Bearer " + issueTicket("token-buyer"));
            StompSession session = connectSession(rawStompClient, connect, errors, disconnected);
            session.subscribe(forbiddenDestination, new MapFrameHandler(new LinkedBlockingQueue<>()));

            assertTrue(disconnected.await(5, TimeUnit.SECONDS) || !errors.isEmpty(),
                    "Forbidden subscribe destination must be rejected: " + forbiddenDestination);
        }
    }

    @Test
    void send01_to_send03_clientStompSendShouldBeRejected() throws Exception {
        for (String targetDestination : List.of(
                "/topic/admin/notifications", // SEND-01
                "/user/queue/notifications",  // SEND-02
                "/app/chat.send"              // SEND-03
        )) {
            BlockingQueue<String> errors = new LinkedBlockingQueue<>();
            CountDownLatch disconnected = new CountDownLatch(1);
            StompHeaders connect = new StompHeaders();
            connect.add("Authorization", "Bearer " + issueTicket("token-buyer"));
            StompSession session = connectSession(rawStompClient, connect, errors, disconnected);

            session.send(targetDestination, Map.of("forged", true));

            assertTrue(disconnected.await(5, TimeUnit.SECONDS) || !errors.isEmpty(),
                    "Client STOMP SEND must be blocked for destination: " + targetDestination);
        }
    }

    @Test
    void reg01_sub04_sub05_reg04_userQueuesReceiveOnlyOwnMessagesWithZeroCrossUserLeakage() throws Exception {
        BlockingQueue<Map<?, ?>> buyerNotifs = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> buyerChatMsgs = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> buyerChatReads = new LinkedBlockingQueue<>();

        BlockingQueue<Map<?, ?>> sellerNotifs = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> sellerChatMsgs = new LinkedBlockingQueue<>();
        BlockingQueue<Map<?, ?>> sellerChatReads = new LinkedBlockingQueue<>();

        StompHeaders buyerConnect = new StompHeaders();
        buyerConnect.add("Authorization", "Bearer " + issueTicket("token-buyer"));
        StompSession buyerSession = connectSession(rawStompClient, buyerConnect, new LinkedBlockingQueue<>(), null);
        buyerSession.subscribe("/user/queue/notifications", new MapFrameHandler(buyerNotifs));
        buyerSession.subscribe("/user/queue/chat.messages", new MapFrameHandler(buyerChatMsgs));
        buyerSession.subscribe("/user/queue/chat.read", new MapFrameHandler(buyerChatReads));

        StompHeaders sellerConnect = new StompHeaders();
        sellerConnect.add("Authorization", "Bearer " + issueTicket("token-seller"));
        StompSession sellerSession = connectSession(rawStompClient, sellerConnect, new LinkedBlockingQueue<>(), null);
        sellerSession.subscribe("/user/queue/notifications", new MapFrameHandler(sellerNotifs));
        sellerSession.subscribe("/user/queue/chat.messages", new MapFrameHandler(sellerChatMsgs));
        sellerSession.subscribe("/user/queue/chat.read", new MapFrameHandler(sellerChatReads));

        // Let SimpleBroker register subscriptions before pushing messages
        Thread.sleep(250);

        webSocketPushPort.pushToUser(buyerId, Map.of("target", "buyer-notif"));
        messagingTemplate.convertAndSendToUser(buyerId.toString(), "/queue/chat.messages", Map.of("target", "buyer-chat"));
        messagingTemplate.convertAndSendToUser(buyerId.toString(), "/queue/chat.read", Map.of("target", "buyer-read"));

        webSocketPushPort.pushToUser(sellerId, Map.of("target", "seller-notif"));
        messagingTemplate.convertAndSendToUser(sellerId.toString(), "/queue/chat.messages", Map.of("target", "seller-chat"));
        messagingTemplate.convertAndSendToUser(sellerId.toString(), "/queue/chat.read", Map.of("target", "seller-read"));

        assertEquals("buyer-notif", assertNotNullAndGetTarget(buyerNotifs));
        assertEquals("buyer-chat", assertNotNullAndGetTarget(buyerChatMsgs));
        assertEquals("buyer-read", assertNotNullAndGetTarget(buyerChatReads));

        assertEquals("seller-notif", assertNotNullAndGetTarget(sellerNotifs));
        assertEquals("seller-chat", assertNotNullAndGetTarget(sellerChatMsgs));
        assertEquals("seller-read", assertNotNullAndGetTarget(sellerChatReads));

        // Ensure zero cross-user leakage
        assertNull(buyerNotifs.poll(250, TimeUnit.MILLISECONDS));
        assertNull(buyerChatMsgs.poll(250, TimeUnit.MILLISECONDS));
        assertNull(buyerChatReads.poll(250, TimeUnit.MILLISECONDS));
        assertNull(sellerNotifs.poll(250, TimeUnit.MILLISECONDS));
        assertNull(sellerChatMsgs.poll(250, TimeUnit.MILLISECONDS));
        assertNull(sellerChatReads.poll(250, TimeUnit.MILLISECONDS));

        buyerSession.disconnect();
        sellerSession.disconnect();
    }

    private String assertNotNullAndGetTarget(BlockingQueue<Map<?, ?>> queue) throws InterruptedException {
        Map<?, ?> payload = queue.poll(5, TimeUnit.SECONDS);
        assertNotNull(payload, "Expected STOMP message on user queue");
        return String.valueOf(payload.get("target"));
    }

    private static class MapFrameHandler implements StompFrameHandler {
        private final BlockingQueue<Map<?, ?>> queue;

        private MapFrameHandler(BlockingQueue<Map<?, ?>> queue) {
            this.queue = queue;
        }

        @Override
        public Type getPayloadType(StompHeaders headers) {
            return Map.class;
        }

        @Override
        public void handleFrame(StompHeaders headers, Object payload) {
            if (payload instanceof Map<?, ?> map) {
                queue.offer(map);
            }
        }
    }
}
