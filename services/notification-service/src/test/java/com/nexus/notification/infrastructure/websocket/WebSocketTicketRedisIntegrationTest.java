package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort.WsTicketPrincipalData;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@ExtendWith(DockerContainerAvailableCondition.class)
class WebSocketTicketRedisIntegrationTest {

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    private static GenericContainer<?> redis;
    private static LettuceConnectionFactory connectionFactory;
    private static StringRedisTemplate redisTemplate;
    private static WebSocketTicketService ticketService;

    @BeforeAll
    static void setUpRedis() {
        redis = new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
                .withExposedPorts(6379);
        redis.start();

        connectionFactory = new LettuceConnectionFactory(redis.getHost(), redis.getMappedPort(6379));
        connectionFactory.afterPropertiesSet();

        redisTemplate = new StringRedisTemplate(connectionFactory);
        redisTemplate.afterPropertiesSet();

        ticketService = new WebSocketTicketService(redisTemplate);
    }

    @AfterAll
    static void tearDownRedis() {
        if (connectionFactory != null) {
            connectionFactory.destroy();
        }
        if (redis != null) {
            redis.stop();
        }
    }

    @Test
    void auth05_singleUseTicketConsumption_shouldSucceedOnceAndRejectReplay() {
        UUID userId = UUID.randomUUID();
        WsTicketResponse response = ticketService.generateTicket(userId, "ADMIN");
        assertNotNull(response.getTicket());

        Optional<WsTicketPrincipalData> firstUse =
                ticketService.validateAndConsumeTicketWithRole(response.getTicket());
        assertTrue(firstUse.isPresent());
        assertEquals(userId, firstUse.get().userId());
        assertEquals("ADMIN", firstUse.get().role());

        Optional<WsTicketPrincipalData> replayUse =
                ticketService.validateAndConsumeTicketWithRole(response.getTicket());
        assertTrue(replayUse.isEmpty(), "Consumed ws-ticket must never be reusable");
    }

    @Test
    void auth04_expiredTicket_shouldBeRejectedAfterRedisTtlExpires() throws InterruptedException {
        UUID userId = UUID.randomUUID();
        WsTicketResponse response = ticketService.generateTicket(userId, "BUYER");
        String redisKey = "ws:ticket:" + response.getTicket();

        // Shorten TTL cleanly on the isolated test key to deterministically verify expiry behavior
        Boolean updated = redisTemplate.expire(redisKey, Duration.ofSeconds(1));
        assertEquals(Boolean.TRUE, updated);

        Thread.sleep(1500);

        Optional<WsTicketPrincipalData> result =
                ticketService.validateAndConsumeTicketWithRole(response.getTicket());
        assertTrue(result.isEmpty(), "Expired ws-ticket must be rejected");
    }

    @Test
    void auth06_concurrentConsume_onlyOneThreadMayWinTicket() throws Exception {
        UUID userId = UUID.randomUUID();
        WsTicketResponse response = ticketService.generateTicket(userId, "SELLER");
        String ticket = response.getTicket();

        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<Optional<WsTicketPrincipalData>>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    startGate.await(5, TimeUnit.SECONDS);
                    return ticketService.validateAndConsumeTicketWithRole(ticket);
                }));
            }

            startGate.countDown();

            int successCount = 0;
            for (Future<Optional<WsTicketPrincipalData>> future : futures) {
                Optional<WsTicketPrincipalData> outcome = future.get(10, TimeUnit.SECONDS);
                if (outcome.isPresent()) {
                    assertEquals(userId, outcome.get().userId());
                    assertEquals("SELLER", outcome.get().role());
                    successCount++;
                }
            }

            assertEquals(1, successCount, "Atomic GETDEL must allow strictly one consumer thread");
        } finally {
            pool.shutdownNow();
        }
    }
}
