package com.nexus.notification.chat.infrastructure.storage;

import com.fasterxml.jackson.databind.JsonNode;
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
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ByteArrayResource;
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
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Real MinIO S3-compatible container + PostgreSQL 16 + embedded Tomcat HTTP integration test.
 * Verifies private bucket enforcement (anonymous S3 GET returns 403), magic-bytes rejection,
 * cross-user/conversation token defense, authenticated download, immediate COMPLAINT Admin revocation,
 * and missing-object 404 + orphan object cleanup.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.task.scheduling.enabled=false"
)
class ChatPrivateMinioStorageIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final GenericContainer<?> MINIO = new GenericContainer<>("elestio/minio:latest")
            .withExposedPorts(9000)
            .withEnv("MINIO_ROOT_USER", "minioadmin")
            .withEnv("MINIO_ROOT_PASSWORD", "minioadmin")
            .withCommand("server", "/data")
            .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000).forStatusCode(200));

    @org.junit.jupiter.api.BeforeAll
    static void startMinio() {
        if (!MINIO.isRunning()) {
            MINIO.start();
        }
    }

    @DynamicPropertySource
    static void registerMinioProperties(DynamicPropertyRegistry registry) {
        String minioUrl = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        registry.add("nexus.chat.storage.endpoint", () -> minioUrl);
        registry.add("nexus.chat.storage.access-key", () -> "minioadmin");
        registry.add("nexus.chat.storage.secret-key", () -> "minioadmin");
        registry.add("nexus.chat.storage.bucket-name", () -> "nexus-chat-attachments");
        registry.add("nexus.chat.storage.path-style-access", () -> "true");
        registry.add("nexus.chat.storage.auto-create-bucket", () -> "true");
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ChatAttachmentStoragePort attachmentStorage;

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

    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;
    private UUID outsiderId;
    private UUID disputeId;

    @BeforeEach
    void setUp() {
        cleanAllTables();
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        outsiderId = UUID.randomUUID();
        disputeId = UUID.randomUUID();

        stubJwt("minio-buyer", buyerId, "BUYER");
        stubJwt("minio-seller", sellerId, "SELLER");
        stubJwt("minio-admin", adminId, "ADMIN");
        stubJwt("minio-outsider", outsiderId, "BUYER");

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Minio Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Minio Seller", "Minio Shop", null, "SELLER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Minio Admin", null, null, "ADMIN")));
        when(userProfileClient.getUserProfile(outsiderId))
                .thenReturn(Optional.of(new UserProfileSnapshot(outsiderId, "Outsider", null, null, "BUYER")));

        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
        when(disputeClient.getDispute("DSP-MINIO-1")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-MINIO-1", UUID.randomUUID(), buyerId, "Minio Buyer", sellerId, "Minio Shop",
                "Headset", "Damaged box", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", Instant.now(), UUID.randomUUID())), 1L));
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
    void privateMinioEndToEnd_enforcesPrivateBucketMagicBytesOwnershipAndImmediateRevocation() throws Exception {
        // Open COMPLAINT conversation for Buyer and Assigned Admin
        ResponseEntity<JsonNode> openBuyer = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-MINIO-1"), jsonHeaders("minio-buyer")),
                JsonNode.class
        );
        assertThat(openBuyer.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String convId = openBuyer.getBody().path("data").path("conversationId").asText();

        ResponseEntity<JsonNode> openAdmin = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("channelType", "COMPLAINT", "disputeId", "DSP-MINIO-1"), jsonHeaders("minio-admin")),
                JsonNode.class
        );
        assertThat(openAdmin.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 1. Invalid spoofed HTML payload rejected BEFORE touching MinIO (400 CHAT_018)
        ResponseEntity<JsonNode> invalidMimeResp = uploadSingleFile(
                convId, "minio-buyer", "evil.jpg", "image/jpeg", "<html>fake</html>".getBytes());
        assertThat(invalidMimeResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(invalidMimeResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_018");

        // 2. Oversized payload (> 10 MB) rejected (400 CHAT_018)
        byte[] tooLarge = new byte[(10 * 1024 * 1024) + 64];
        tooLarge[0] = (byte) 0xFF;
        tooLarge[1] = (byte) 0xD8;
        tooLarge[2] = (byte) 0xFF;
        ResponseEntity<JsonNode> tooLargeResp = uploadSingleFile(
                convId, "minio-buyer", "large.jpg", "image/jpeg", tooLarge);
        assertThat(tooLargeResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(tooLargeResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_018");

        // 3. Valid PNG uploaded into PRIVATE bucket nexus-chat-attachments
        byte[] validPng = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 11, 22, 33, 44};
        ResponseEntity<JsonNode> uploadOk = uploadSingleFile(
                convId, "minio-buyer", "damage-proof.png", "image/png", validPng);
        assertThat(uploadOk.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String token = uploadOk.getBody().path("data").get(0).path("attachmentToken").asText();
        String mediaId = uploadOk.getBody().path("data").get(0).path("mediaId").asText();
        assertThat(mediaId).startsWith("chat/" + convId + "/");

        // Direct anonymous HTTP GET on MinIO object URL MUST be 403 Access Denied (private bucket!)
        String directMinioObjectUrl = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000)
                + "/nexus-chat-attachments/" + mediaId;
        HttpResponse<byte[]> directMinioResp = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(directMinioObjectUrl)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray()
        );
        assertThat(directMinioResp.statusCode()).isEqualTo(HttpStatus.FORBIDDEN.value());

        // 4. Seller (different user!) trying to send Buyer's upload token MUST be rejected (403)
        ResponseEntity<JsonNode> stolenTokenResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "messageType", "IMAGE",
                        "content", "Stolen token",
                        "attachments", List.of(Map.of("attachmentToken", token)),
                        "clientMessageId", "stolen-1"
                ), jsonHeaders("minio-seller")),
                JsonNode.class
        );
        assertThat(stolenTokenResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // 5. Buyer sends IMAGE message -> 201 Created
        ResponseEntity<JsonNode> sendOk = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "messageType", "IMAGE",
                        "content", "Proof photo",
                        "attachments", List.of(Map.of("attachmentToken", token)),
                        "clientMessageId", "minio-msg-1"
                ), jsonHeaders("minio-buyer")),
                JsonNode.class
        );
        assertThat(sendOk.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode persistedAttachment = sendOk.getBody().path("data").path("attachments").get(0);
        String attId = persistedAttachment.path("attachmentId").asText();
        String downloadUrl = persistedAttachment.path("fileUrl").asText();
        assertThat(downloadUrl).isEqualTo("/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download");
        assertThat(persistedAttachment.has("mediaId")).isFalse();
        assertThat(sendOk.getBody().toString()).doesNotContain(mediaId);

        ResponseEntity<JsonNode> historyOk = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/messages",
                HttpMethod.GET,
                new HttpEntity<>(bearerOnlyHeaders("minio-buyer")),
                JsonNode.class
        );
        assertThat(historyOk.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(historyOk.getBody().path("data").path("items").get(0).path("attachments").get(0).has("mediaId")).isFalse();
        assertThat(historyOk.getBody().toString()).doesNotContain(mediaId);

        // Assigned Admin downloads private evidence via backend proxy -> 200 OK with exact bytes & private headers
        ResponseEntity<byte[]> adminDownload = restTemplate.exchange(
                "http://localhost:" + port + downloadUrl,
                HttpMethod.GET,
                new HttpEntity<>(bearerOnlyHeaders("minio-admin")),
                byte[].class
        );
        assertThat(adminDownload.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(adminDownload.getBody()).containsExactly(validPng);
        assertThat(adminDownload.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(adminDownload.getHeaders().getCacheControl()).contains("no-store");

        // Outsider download -> 403 Forbidden
        ResponseEntity<JsonNode> outsiderDownload = restTemplate.exchange(
                "http://localhost:" + port + downloadUrl,
                HttpMethod.GET,
                new HttpEntity<>(bearerOnlyHeaders("minio-outsider")),
                JsonNode.class
        );
        assertThat(outsiderDownload.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // 6. Revoke Admin in Commerce -> same JWT download immediately returns 403 Forbidden
        when(disputeClient.getDispute("DSP-MINIO-1")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-MINIO-1", UUID.randomUUID(), buyerId, "Minio Buyer", sellerId, "Minio Shop",
                "Headset", "Damaged box", "UNDER_REVIEW", true, List.of(), 2L));
        ResponseEntity<JsonNode> revokedDownload = restTemplate.exchange(
                "http://localhost:" + port + downloadUrl,
                HttpMethod.GET,
                new HttpEntity<>(bearerOnlyHeaders("minio-admin")),
                JsonNode.class
        );
        assertThat(revokedDownload.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(revokedDownload.getBody().path("error").path("code").asText()).isEqualTo("CHAT_005");

        // 7. Missing S3 object behavior + orphan cleanup helper returns 404 CHAT_024
        attachmentStorage.deleteObjectQuietly(mediaId);
        ResponseEntity<JsonNode> missingObjectResp = restTemplate.exchange(
                "http://localhost:" + port + downloadUrl,
                HttpMethod.GET,
                new HttpEntity<>(bearerOnlyHeaders("minio-buyer")),
                JsonNode.class
        );
        assertThat(missingObjectResp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(missingObjectResp.getBody().path("error").path("code").asText()).isEqualTo("CHAT_024");
    }

    private ResponseEntity<JsonNode> uploadSingleFile(
            String convId,
            String jwtToken,
            String filename,
            String partContentType,
            byte[] content
    ) {
        HttpHeaders partHeaders = new HttpHeaders();
        partHeaders.setContentType(MediaType.parseMediaType(partContentType));
        HttpEntity<ByteArrayResource> fileEntity = new HttpEntity<>(new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        }, partHeaders);

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("files", fileEntity);

        HttpHeaders headers = bearerOnlyHeaders(jwtToken);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        return restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/chat/conversations/" + convId + "/attachments",
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                JsonNode.class
        );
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
