package com.nexus.notification.chat.interfaces.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Embedded HTTP integration test (TestRestTemplate + Spring Security JWT filter + PostgreSQL Testcontainer).
 * Peer HTTP adapters are mocked via Spring @MockBean boundaries (not multi-JVM cross-service E2E).
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.task.scheduling.enabled=false"
)
class ChatConversationHttpIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Value("${nexus.internal.token}")
    private String internalToken;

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

    @MockBean
    private UserProfileClientPort userProfileClient;

    @MockBean
    private UserAuthorizationClientPort userAuthorizationClient;

    @MockBean
    private ItemSnapshotClientPort itemSnapshotClient;

    @MockBean
    private DisputeClientPort disputeClient;

    private UUID buyerId;
    private UUID sellerId;
    private UUID outsiderId;
    private UUID adminId;
    private UUID secondAdminId;

    @BeforeEach
    void setUp() {
        cleanTables();
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        outsiderId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        secondAdminId = UUID.randomUUID();

        stubJwt("jwt-buyer", buyerId, "BUYER");
        stubJwt("jwt-seller", sellerId, "SELLER");
        stubJwt("jwt-outsider", outsiderId, "BUYER");
        stubJwt("jwt-admin", adminId, "ADMIN");
        stubJwt("jwt-admin-2", secondAdminId, "ADMIN");

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Http Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Http Seller", "Nexus Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(outsiderId))
                .thenReturn(Optional.of(new UserProfileSnapshot(outsiderId, "Outsider", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin", null, null, "ADMIN")));
        when(userProfileClient.getUserProfile(secondAdminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(secondAdminId, "Admin Two", null, null, "ADMIN")));

        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
        when(userAuthorizationClient.getUserAuthorization(secondAdminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        secondAdminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
    }

    @AfterEach
    void cleanTables() {
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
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

    @Test
    void fullHttpLifecycle_openListAndInspectSharedItems_enforcingSecurity() {
        // 1. Anonymous rejected with 401
        ResponseEntity<JsonNode> unauthResp = restTemplate.getForEntity(
                "http://localhost:" + port + "/api/v1/chat/conversations", JsonNode.class);
        assertThat(unauthResp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // 2. Self-chat rejected with 400
        ResponseEntity<JsonNode> selfChatResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMMERCE", "targetSellerId", buyerId.toString()), bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(selfChatResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(selfChatResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_006");

        // 3. Valid open COMMERCE with server-verified product snapshot -> 201 Created, then 200 OK on reuse
        UUID productId = UUID.randomUUID();
        when(itemSnapshotClient.fetchProductSnapshot(productId, null))
                .thenReturn(new ProductSnapshot(
                        productId, null, sellerId, "Keychron Q1 Pro", "https://img/q1.jpg",
                        BigDecimal.valueOf(4200000), "VND", "ACTIVE", null, null, null, List.of()));

        Map<String, Object> validBody = Map.of(
                "channelType", "COMMERCE",
                "targetSellerId", sellerId.toString(),
                "attachedItem", Map.of("itemType", "PRODUCT", "itemId", productId.toString())
        );

        ResponseEntity<JsonNode> createResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(validBody, bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(createResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String convId = createResp.getBody().path("data").path("conversationId").asText();
        assertThat(convId).isNotBlank();

        ResponseEntity<JsonNode> reuseResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(validBody, bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(reuseResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reuseResp.getBody().path("data").path("conversationId").asText()).isEqualTo(convId);

        // 4. Seller sees conversation via GET /conversations
        ResponseEntity<JsonNode> listResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations?channelType=COMMERCE&role=SELLER&keyword=Keychron",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-seller")),
                JsonNode.class
        );
        assertThat(listResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listResp.getBody().path("data").path("totalElements").asLong()).isEqualTo(1L);
        assertThat(listResp.getBody().path("data").path("items").get(0).path("conversationId").asText()).isEqualTo(convId);

        // 5. Buyer retrieves shared items, Outsider & Admin blocked with 403
        ResponseEntity<JsonNode> itemsResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(itemsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(itemsResp.getBody().path("data").get(0).path("itemSnapshot").path("title").asText())
                .isEqualTo("Keychron Q1 Pro");
        assertThat(itemsResp.getBody().path("data").get(0).path("shareCount").asInt()).isEqualTo(2);

        ResponseEntity<JsonNode> outsiderItemsResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-outsider")),
                JsonNode.class
        );
        assertThat(outsiderItemsResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<JsonNode> adminListResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(adminListResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(adminListResp.getBody().path("data").path("totalElements").asLong()).isZero();
    }

    @Test
    void complaintHttpAuthorization_thirdPartyBlocked403_andValidDisputeReturnsComplaintDetail() {
        UUID disputeId = UUID.randomUUID();
        when(disputeClient.getDispute("DSP-HTTP-1"))
                .thenReturn(new DisputeSnapshot(
                        disputeId, "DSP-HTTP-1", UUID.randomUUID(), buyerId, "Http Buyer", sellerId, "Nexus Store",
                        "Sony Camera", "Missing lens", "OPEN", true));

        ResponseEntity<JsonNode> outsiderResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-HTTP-1"), bearerHeaders("jwt-outsider")),
                JsonNode.class
        );
        assertThat(outsiderResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(outsiderResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_005");

        ResponseEntity<JsonNode> buyerResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-HTTP-1"), bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(buyerResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(buyerResp.getBody().path("data").path("complaintDetail").path("disputeCode").asText())
                .isEqualTo("DSP-HTTP-1");
    }

    @Test
    void complaintAdminAuthorization_revocationSyncFailClosedAndOldJwtBlockedEndToEndHttp() {
        UUID disputeId = UUID.randomUUID();
        DisputeSnapshot assignedBothSnapshot = new DisputeSnapshot(
                disputeId, "DSP-HTTP-SEC", UUID.randomUUID(), buyerId, "Http Buyer", sellerId, "Nexus Store",
                "MacBook Pro", "Trackpad click broken", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "MODERATOR", Instant.now(), UUID.randomUUID())), 1L
        );
        when(disputeClient.getDispute("DSP-HTTP-SEC")).thenReturn(assignedBothSnapshot);
        when(disputeClient.getDispute(disputeId.toString())).thenReturn(assignedBothSnapshot);

        // 1. Unassigned secondAdminId blocked 403 on POST /conversations (AUTH-03)
        ResponseEntity<JsonNode> unassignedResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-HTTP-SEC"), bearerHeaders("jwt-admin-2")),
                JsonNode.class
        );
        assertThat(unassignedResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(unassignedResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_005");

        // 2. Assigned adminId joins with MODERATOR role using canonical DSP code (AUTH-04, AUTH-12)
        ResponseEntity<JsonNode> modJoinResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-HTTP-SEC"), bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(modJoinResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String convId = modJoinResp.getBody().path("data").path("conversationId").asText();

        // Same dispute requested via UUID reuses same canonical conversation for assigned admin
        ResponseEntity<JsonNode> uuidReuseResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", disputeId.toString()), bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(uuidReuseResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(uuidReuseResp.getBody().path("data").path("conversationId").asText()).isEqualTo(convId);

        // 3. Downstream user-service outage -> 503 CHAT_DOWNSTREAM_UNAVAILABLE fail-closed (AUTH-08)
        org.mockito.Mockito.doThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE))
                .when(userAuthorizationClient).getUserAuthorization(adminId);
        ResponseEntity<JsonNode> outageResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(outageResp.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(outageResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_022");

        // 4. User status becomes SUSPENDED in user-service even though old ADMIN JWT still valid -> 403 (AUTH-05, AUTH-16)
        org.mockito.Mockito.doReturn(Optional.of(new UserAuthorizationSnapshot(
                adminId, "ADMIN", "SUSPENDED", false, false, false, List.of(), Instant.now())))
                .when(userAuthorizationClient).getUserAuthorization(adminId);
        ResponseEntity<JsonNode> suspendedResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(suspendedResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Re-restore ACTIVE ADMIN, then revoke assignment in Commerce & invoke internal sync (AUTH-24, AUTH-14, AUTH-15)
        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
        when(disputeClient.getDispute("DSP-HTTP-SEC")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-HTTP-SEC", UUID.randomUUID(), buyerId, "Http Buyer", sellerId, "Nexus Store",
                "MacBook Pro", "Trackpad click broken", "UNDER_REVIEW", true, List.of(), 2L));

        // Client JWT cannot invoke internal sync (must return 401 NOTIF_INVALID_INTERNAL_TOKEN)
        java.net.http.HttpRequest clientSyncReq = java.net.http.HttpRequest.newBuilder()
                .uri(java.net.URI.create("http://localhost:" + port + "/api/v1/internal/chat/disputes/DSP-HTTP-SEC/assignments/sync"))
                .header("Authorization", "Bearer jwt-admin")
                .header("Content-Type", "application/json")
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString("{\"assignmentVersion\":2}"))
                .build();
        java.net.http.HttpResponse<String> clientSyncAttempt;
        try {
            clientSyncAttempt = java.net.http.HttpClient.newHttpClient()
                    .send(clientSyncReq, java.net.http.HttpResponse.BodyHandlers.ofString());
        } catch (Exception ex) {
            throw new IllegalStateException("Failed sending clientSyncAttempt", ex);
        }
        assertThat(clientSyncAttempt.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(clientSyncAttempt.body()).contains("NOTIF_INVALID_INTERNAL_TOKEN");

        HttpHeaders internalHeaders = new HttpHeaders();
        internalHeaders.setContentType(MediaType.APPLICATION_JSON);
        internalHeaders.set("X-Internal-Token", internalToken);
        ResponseEntity<JsonNode> validSync = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/chat/disputes/DSP-HTTP-SEC/assignments/sync",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("assignmentVersion", 2), internalHeaders),
                JsonNode.class
        );
        assertThat(validSync.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Revoked admin no longer sees conversation on API 2 & gets 403 on API 5 (AUTH-15, AUTH-17)
        ResponseEntity<JsonNode> revokedList = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations?channelType=COMPLAINT&keyword=DSP-HTTP-SEC",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(revokedList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(revokedList.getBody().path("data").path("totalElements").asLong()).isZero();

        ResponseEntity<JsonNode> revokedItems = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/items",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-admin")),
                JsonNode.class
        );
        assertThat(revokedItems.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Buyer still retains full access to COMPLAINT conversation & items
        ResponseEntity<JsonNode> buyerList = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations?channelType=COMPLAINT",
                HttpMethod.GET,
                new HttpEntity<>(bearerHeaders("jwt-buyer")),
                JsonNode.class
        );
        assertThat(buyerList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(buyerList.getBody().path("data").path("totalElements").asLong()).isEqualTo(1L);
    }
}
