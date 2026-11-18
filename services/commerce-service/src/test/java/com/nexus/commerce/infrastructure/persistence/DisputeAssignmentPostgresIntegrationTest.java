package com.nexus.commerce.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.commerce.application.service.DisputeAssignmentService;
import com.nexus.commerce.application.service.DisputeAssignmentService.AssignmentView;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "nexus.internal.token=it-secret-commerce-token",
                "spring.task.scheduling.enabled=false"
        }
)
class DisputeAssignmentPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private DisputeJpaRepository disputeRepository;

    @Autowired
    private DisputeAssignmentJpaRepository assignmentRepository;

    @Autowired
    private DisputeAssignmentAuditLogJpaRepository auditLogRepository;

    @Autowired
    private DisputeAssignmentService assignmentService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Autowired
    private TransactionTemplate transactionTemplate;

    private static final Map<UUID, String> STUB_USER_JSON = new ConcurrentHashMap<>();
    private static final AtomicInteger FORCED_HTTP_STATUS = new AtomicInteger(0);
    private static final AtomicReference<String> LAST_INTERNAL_TOKEN = new AtomicReference<>();
    private static HttpServer userAuthStubServer;

    @BeforeAll
    static synchronized void startUserAuthStub() throws IOException {
        ensureUserAuthStubStarted();
    }

    private static synchronized void ensureUserAuthStubStarted() throws IOException {
        if (userAuthStubServer != null) {
            return;
        }
        userAuthStubServer = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        userAuthStubServer.createContext("/api/v1/internal/users/", exchange -> {
            LAST_INTERNAL_TOKEN.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
            int forced = FORCED_HTTP_STATUS.get();
            if (forced > 0) {
                byte[] err = "{\"success\":false}".getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(forced, err.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(err);
                }
                return;
            }
            if (!"it-secret-commerce-token".equals(LAST_INTERNAL_TOKEN.get())) {
                byte[] unauth = "{\"success\":false,\"error\":{\"code\":\"USR_INVALID_INTERNAL_TOKEN\"}}"
                        .getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(401, unauth.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(unauth);
                }
                return;
            }
            String path = exchange.getRequestURI().getPath();
            String prefix = "/api/v1/internal/users/";
            String suffix = "/authorization";
            if (!path.startsWith(prefix) || !path.endsWith(suffix)) {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            UUID uid = UUID.fromString(path.substring(prefix.length(), path.length() - suffix.length()));
            String json = STUB_USER_JSON.get(uid);
            if (json == null) {
                exchange.sendResponseHeaders(404, -1);
                return;
            }
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        userAuthStubServer.start();
    }

    @DynamicPropertySource
    static void registerUserServiceStubUrl(DynamicPropertyRegistry registry) throws IOException {
        ensureUserAuthStubStarted();
        registry.add("nexus.services.user.url",
                () -> "http://127.0.0.1:" + userAuthStubServer.getAddress().getPort());
    }

    private final List<UUID> createdDisputeIds = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        STUB_USER_JSON.clear();
        FORCED_HTTP_STATUS.set(0);
        LAST_INTERNAL_TOKEN.set(null);
        if (!createdDisputeIds.isEmpty()) {
            disputeRepository.deleteAllById(createdDisputeIds);
            createdDisputeIds.clear();
        }
    }

    @Test
    void migrationV14_preservesLegacyDisputesCreatesZeroFakeAssignmentsAndZeroCrossSchemaFks() {
        assertThat(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).isPresent();
        assertThat(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8820")).isPresent();
        assertThat(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8819")).isPresent();
        assertThat(assignmentRepository.count()).isZero();

        Integer crossSchemaFkCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM information_schema.table_constraints tc
                JOIN information_schema.constraint_column_usage ccu
                  ON tc.constraint_name = ccu.constraint_name
                 AND tc.table_schema = ccu.table_schema
                WHERE tc.constraint_type = 'FOREIGN KEY'
                  AND tc.table_schema = 'commerce_svc'
                  AND tc.table_name IN ('dispute_assignments', 'dispute_assignment_audit_logs')
                  AND ccu.table_schema <> 'commerce_svc'
                """, Integer.class);
        assertThat(crossSchemaFkCount).isZero();

        // Legacy unresolved dispute must fail closed before assignment
        assertThatThrownBy(() -> assignmentService.assignAdmin(
                "DSP-8821", UUID.randomUUID(), true, UUID.randomUUID(), true, "ADMIN", "Legacy"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
    }

    @Test
    void concurrentMax3Assignment_enforcesStrictCapInPostgresWithLockAndAuditTrail() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID supervisorId = UUID.randomUUID();
        String code = "DSP-ASGN-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        DisputeJpaEntity dispute = disputeRepository.saveAndFlush(DisputeJpaEntity.builder()
                .disputeCode(code)
                .buyerId(buyerId.toString())
                .buyerName("Buyer")
                .sellerId(sellerId.toString())
                .sellerName("Seller")
                .itemTitle("High-End Camera")
                .escrowAmount(BigDecimal.valueOf(1500))
                .typeBadge("ESCROW HOLD")
                .reasonTitle("Defect check")
                .status("OPEN")
                .build());
        createdDisputeIds.add(dispute.getDisputeId());

        int threads = 5;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch gate = new CountDownLatch(1);
        List<Future<Boolean>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threads; i++) {
                final UUID targetAdmin = UUID.randomUUID();
                final int idx = i;
                futures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    try {
                        assignmentService.assignAdmin(
                                code, supervisorId, true, targetAdmin, true,
                                idx % 2 == 0 ? "ADMIN" : "MODERATOR", "Concurrent assign " + idx);
                        return true;
                    } catch (BusinessException ex) {
                        if (ex.getErrorCode() == CommerceErrorCode.DISPUTE_ASSIGNMENT_LIMIT_EXCEEDED) {
                            return false;
                        }
                        throw ex;
                    }
                }));
            }
            gate.countDown();

            int succeeded = 0;
            for (Future<Boolean> f : futures) {
                if (Boolean.TRUE.equals(f.get(15, TimeUnit.SECONDS))) {
                    succeeded++;
                }
            }

            assertThat(succeeded).isEqualTo(DisputeAssignmentService.MAX_ACTIVE_ADMINS_PER_DISPUTE);
            List<AssignmentView> active = assignmentService.listActiveAssignments(dispute.getDisputeId());
            assertThat(active).hasSize(3);
            assertThat(assignmentService.listAuditLogs(dispute.getDisputeId())).hasSize(3);

            // Verify DB partial unique constraint uq_dispute_assignment_active rejects duplicate ACTIVE insert directly
            UUID firstAdminId = active.get(0).adminId();
            assertThatThrownBy(() -> jdbcTemplate.update("""
                    INSERT INTO commerce_svc.dispute_assignments
                    (assignment_id, dispute_id, admin_id, assignment_role, status, assigned_by)
                    VALUES (?, ?, ?, 'ADMIN', 'ACTIVE', ?)
                    """, UUID.randomUUID(), dispute.getDisputeId(), firstAdminId, supervisorId))
                    .isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void revokeAndReassign_updatesInternalSnapshotAndPreservesImmutableAuditLogs() {
        UUID supervisorId = UUID.randomUUID();
        UUID adminA = UUID.randomUUID();
        UUID adminB = UUID.randomUUID();
        String code = "DSP-REV-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        DisputeJpaEntity dispute = disputeRepository.saveAndFlush(DisputeJpaEntity.builder()
                .disputeCode(code)
                .buyerId(UUID.randomUUID().toString())
                .buyerName("Buyer")
                .sellerId(UUID.randomUUID().toString())
                .sellerName("Seller")
                .itemTitle("Omega Watch")
                .escrowAmount(BigDecimal.valueOf(3000))
                .typeBadge("AUTHENTICITY")
                .reasonTitle("Bezel check")
                .status("OPEN")
                .build());
        createdDisputeIds.add(dispute.getDisputeId());

        assignmentService.assignAdmin(code, supervisorId, true, adminA, true, "MODERATOR", "Initial");

        HttpHeaders internalHeaders = new HttpHeaders();
        internalHeaders.set("X-Internal-Token", "it-secret-commerce-token");
        ResponseEntity<JsonNode> snap1 = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + code,
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(snap1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snap1.getBody().path("data").path("activeAssignedAdmins")).hasSize(1);
        assertThat(snap1.getBody().path("data").path("activeAssignedAdmins").get(0).path("adminId").asText())
                .isEqualTo(adminA.toString());
        long versionBefore = snap1.getBody().path("data").path("assignmentVersion").asLong();

        assignmentService.revokeAssignment(code, supervisorId, true, adminA, "Reassigned shift");
        assignmentService.assignAdmin(code, supervisorId, true, adminB, true, "ADMIN", "Takeover");

        ResponseEntity<JsonNode> snap2 = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + dispute.getDisputeId(),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(snap2.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snap2.getBody().path("data").path("activeAssignedAdmins")).hasSize(1);
        assertThat(snap2.getBody().path("data").path("activeAssignedAdmins").get(0).path("adminId").asText())
                .isEqualTo(adminB.toString());
        assertThat(snap2.getBody().path("data").path("assignmentVersion").asLong()).isGreaterThan(versionBefore);

        assertThat(assignmentService.listAuditLogs(dispute.getDisputeId()))
                .extracting(a -> a.action())
                .containsExactly("ASSIGNED", "REVOKED", "REASSIGNED");
    }

    @Test
    void adminDisputeHttpEndpoints_enforceAdminJwtAndBlockAnonymousBuyerSeller() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        stubJwt("jwt-buyer", buyerId, "BUYER");
        stubJwt("jwt-seller", sellerId, "SELLER");
        stubJwt("jwt-admin", adminId, "ADMIN");

        ResponseEntity<JsonNode> anon = restTemplate.getForEntity(
                "http://localhost:" + port + "/api/v1/admin/disputes", JsonNode.class);
        assertThat(anon.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        HttpHeaders buyerHeaders = new HttpHeaders();
        buyerHeaders.setBearerAuth("jwt-buyer");
        ResponseEntity<JsonNode> buyer = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes",
                HttpMethod.GET, new HttpEntity<>(buyerHeaders), JsonNode.class);
        assertThat(buyer.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        HttpHeaders sellerHeaders = new HttpHeaders();
        sellerHeaders.setBearerAuth("jwt-seller");
        ResponseEntity<JsonNode> seller = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes",
                HttpMethod.GET, new HttpEntity<>(sellerHeaders), JsonNode.class);
        assertThat(seller.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        HttpHeaders adminHeaders = new HttpHeaders();
        adminHeaders.setBearerAuth("jwt-admin");
        ResponseEntity<JsonNode> admin = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes",
                HttpMethod.GET, new HttpEntity<>(adminHeaders), JsonNode.class);
        assertThat(admin.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(admin.getBody().path("success").asBoolean()).isTrue();
    }

    @Test
    void d10WriteApis_liveHttpWithEmbeddedUserAuthStub_enforcesAuthAndConcurrencyAndCanonicalSnap() throws Exception {
        UUID leadAdmin = UUID.randomUUID();
        UUID plainAdmin = UUID.randomUUID();
        UUID targetAdmin1 = UUID.randomUUID();
        UUID targetAdmin2 = UUID.randomUUID();
        UUID targetAdmin3 = UUID.randomUUID();
        UUID targetAdmin4 = UUID.randomUUID();
        UUID buyerUser = UUID.randomUUID();
        UUID suspendedAdmin = UUID.randomUUID();

        stubJwt("jwt-lead", leadAdmin, "ADMIN");
        stubJwt("jwt-plain", plainAdmin, "ADMIN");

        stubUserAuth(leadAdmin, "ADMIN", "ACTIVE", true, false, true, List.of("DISPUTE_ASSIGN"));
        stubUserAuth(plainAdmin, "ADMIN", "ACTIVE", true, false, true, List.of());
        stubUserAuth(targetAdmin1, "ADMIN", "ACTIVE", true, false, true, List.of());
        stubUserAuth(targetAdmin2, "ADMIN", "ACTIVE", true, false, true, List.of());
        stubUserAuth(targetAdmin3, "ADMIN", "ACTIVE", true, false, true, List.of());
        stubUserAuth(targetAdmin4, "ADMIN", "ACTIVE", true, false, true, List.of());
        stubUserAuth(buyerUser, "BUYER", "ACTIVE", true, false, false, List.of());
        stubUserAuth(suspendedAdmin, "ADMIN", "SUSPENDED", false, false, false, List.of("DISPUTE_ASSIGN"));

        String codeA = "DSP-D10A-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String codeB = "DSP-D10B-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        DisputeJpaEntity disputeA = saveCanonicalDispute(codeA);
        DisputeJpaEntity disputeB = saveCanonicalDispute(codeB);

        HttpHeaders leadHeaders = new HttpHeaders();
        leadHeaders.setBearerAuth("jwt-lead");
        leadHeaders.setContentType(MediaType.APPLICATION_JSON);

        // AUTH-04: plain ADMIN cannot POST assignment
        HttpHeaders plainHeaders = new HttpHeaders();
        plainHeaders.setBearerAuth("jwt-plain");
        plainHeaders.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<JsonNode> plainPost = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin1 + "\"}", plainHeaders),
                JsonNode.class
        );
        assertThat(plainPost.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(LAST_INTERNAL_TOKEN.get()).isEqualTo("it-secret-commerce-token");

        // AUTH-05: lead ADMIN with DISPUTE_ASSIGN assigns targetAdmin1 by DSP code -> 201 Created
        ResponseEntity<JsonNode> post1 = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin1 + "\",\"assignmentRole\":\"MODERATOR\",\"reason\":\"Assign 1\"}", leadHeaders),
                JsonNode.class
        );
        assertThat(post1.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID assignmentA1 = UUID.fromString(post1.getBody().path("data").path("assignmentId").asText());

        // AUTH-19 & AUTH-14: Duplicate assign using canonical UUID instead of DSP code -> 409 CONFLICT
        ResponseEntity<JsonNode> dupUuid = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + disputeA.getDisputeId() + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin1 + "\",\"reason\":\"Duplicate by UUID\"}", leadHeaders),
                JsonNode.class
        );
        assertThat(dupUuid.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(dupUuid.getBody().path("error").path("code").asText()).isEqualTo("COMMERCE_DISPUTE_ASSIGNMENT_ALREADY_ACTIVE");

        // AUTH-08 / AUTH-09 / AUTH-10: target BUYER, SUSPENDED target, self-assign -> 400
        assertThat(restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST, new HttpEntity<>("{\"adminId\":\"" + buyerUser + "\"}", leadHeaders), JsonNode.class
        ).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST, new HttpEntity<>("{\"adminId\":\"" + suspendedAdmin + "\"}", leadHeaders), JsonNode.class
        ).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST, new HttpEntity<>("{\"adminId\":\"" + leadAdmin + "\"}", leadHeaders), JsonNode.class
        ).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // Plain active ADMIN CAN read GET assignments
        ResponseEntity<JsonNode> plainGet = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + disputeA.getDisputeId() + "/assignments",
                HttpMethod.GET, new HttpEntity<>(plainHeaders), JsonNode.class
        );
        assertThat(plainGet.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(plainGet.getBody().path("data")).hasSize(1);

        // AUTH-16: Cross-dispute DELETE (assignmentA1 of disputeA invoked on disputeB URL) -> 404
        ResponseEntity<JsonNode> crossDelete = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeB + "/assignments/" + assignmentA1,
                HttpMethod.DELETE, new HttpEntity<>(leadHeaders), JsonNode.class
        );
        assertThat(crossDelete.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // Assign targetAdmin2 on disputeB then verify concurrent max-3 cap over real HTTP on disputeB
        List<UUID> concurrentCandidates = List.of(targetAdmin1, targetAdmin2, targetAdmin3, targetAdmin4, UUID.randomUUID());
        stubUserAuth(concurrentCandidates.get(4), "ADMIN", "ACTIVE", true, false, true, List.of());
        ExecutorService pool = Executors.newFixedThreadPool(5);
        CountDownLatch gate = new CountDownLatch(1);
        List<Future<HttpStatus>> raceFutures = new ArrayList<>();
        try {
            for (UUID candidate : concurrentCandidates) {
                raceFutures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    ResponseEntity<JsonNode> r = restTemplate.exchange(
                            "http://localhost:" + port + "/api/v1/admin/disputes/" + codeB + "/assignments",
                            HttpMethod.POST,
                            new HttpEntity<>("{\"adminId\":\"" + candidate + "\",\"reason\":\"Race HTTP\"}", leadHeaders),
                            JsonNode.class
                    );
                    return HttpStatus.valueOf(r.getStatusCode().value());
                }));
            }
            gate.countDown();
            int createdCount = 0;
            int conflictCount = 0;
            for (Future<HttpStatus> f : raceFutures) {
                HttpStatus s = f.get(15, TimeUnit.SECONDS);
                if (s == HttpStatus.CREATED) createdCount++;
                else if (s == HttpStatus.CONFLICT) conflictCount++;
            }
            assertThat(createdCount).isEqualTo(3);
            assertThat(conflictCount).isEqualTo(2);
        } finally {
            pool.shutdownNow();
        }

        // AUTH-18: DELETE revoke assignmentA1 updates InternalDisputeSnapshot & increments assignmentVersion
        HttpHeaders internalHeaders = new HttpHeaders();
        internalHeaders.set("X-Internal-Token", "it-secret-commerce-token");
        long versionBefore = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + codeA,
                HttpMethod.GET, new HttpEntity<>(internalHeaders), JsonNode.class
        ).getBody().path("data").path("assignmentVersion").asLong();

        ResponseEntity<JsonNode> delResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments/" + assignmentA1 + "?reason=ShiftEnded",
                HttpMethod.DELETE, new HttpEntity<>(leadHeaders), JsonNode.class
        );
        assertThat(delResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(delResp.getBody().path("data").path("status").asText()).isEqualTo("REVOKED");

        ResponseEntity<JsonNode> snapAfterDelete = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + disputeA.getDisputeId(),
                HttpMethod.GET, new HttpEntity<>(internalHeaders), JsonNode.class
        );
        assertThat(snapAfterDelete.getBody().path("data").path("activeAssignedAdmins")).isEmpty();
        assertThat(snapAfterDelete.getBody().path("data").path("assignmentVersion").asLong()).isGreaterThan(versionBefore);

        // AUTH-07: Same leadAdmin JWT immediately blocked 403 once DISPUTE_ASSIGN revoked at user-service
        stubUserAuth(leadAdmin, "ADMIN", "ACTIVE", true, false, true, List.of());
        ResponseEntity<JsonNode> staleJwtPost = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin2 + "\"}", leadHeaders),
                JsonNode.class
        );
        assertThat(staleJwtPost.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // AUTH-13: User Service returns 500 -> fail-closed 503
        FORCED_HTTP_STATUS.set(500);
        ResponseEntity<JsonNode> unavailableResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin2 + "\"}", leadHeaders),
                JsonNode.class
        );
        assertThat(unavailableResp.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(unavailableResp.getBody().path("error").path("code").asText()).isEqualTo("COMMERCE_USER_SERVICE_UNAVAILABLE");

        // AUTH-11: User Service returns malformed JSON -> fail-closed 503
        FORCED_HTTP_STATUS.set(0);
        STUB_USER_JSON.put(leadAdmin, "{\"success\":true,\"data\":{\"role\":\"UNKNOWN\"}}");
        ResponseEntity<JsonNode> malformedResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/admin/disputes/" + codeA + "/assignments",
                HttpMethod.POST,
                new HttpEntity<>("{\"adminId\":\"" + targetAdmin2 + "\"}", leadHeaders),
                JsonNode.class
        );
        assertThat(malformedResp.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

        // Verify local Transaction rollback preserves clean DB
        stubUserAuth(leadAdmin, "ADMIN", "ACTIVE", true, false, true, List.of("DISPUTE_ASSIGN"));
        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(tx -> {
            assignmentService.assignAdmin(codeA, leadAdmin, true, targetAdmin3, true, "ADMIN", "Will rollback");
            throw new IllegalStateException("Forced rollback");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(assignmentService.listActiveAssignments(disputeA.getDisputeId())).isEmpty();
    }

    private DisputeJpaEntity saveCanonicalDispute(String code) {
        DisputeJpaEntity dispute = disputeRepository.saveAndFlush(DisputeJpaEntity.builder()
                .disputeCode(code)
                .buyerId(UUID.randomUUID().toString())
                .buyerName("Buyer")
                .sellerId(UUID.randomUUID().toString())
                .sellerName("Seller")
                .itemTitle("Canonical Lot " + code)
                .escrowAmount(BigDecimal.valueOf(2000))
                .typeBadge("ESCROW HOLD")
                .reasonTitle("Verify item")
                .status("OPEN")
                .build());
        createdDisputeIds.add(dispute.getDisputeId());
        return dispute;
    }

    private void stubUserAuth(UUID id, String role, String status, boolean active, boolean deleted, boolean eligibleAdmin, List<String> permissions) {
        String permsJson = permissions.stream()
                .map(p -> "\"" + p + "\"")
                .collect(java.util.stream.Collectors.joining(","));
        STUB_USER_JSON.put(id, """
                {
                  "success": true,
                  "data": {
                    "userId": "%s",
                    "role": "%s",
                    "status": "%s",
                    "active": %s,
                    "deleted": %s,
                    "eligibleAdmin": %s,
                    "permissions": [%s],
                    "evaluatedAt": "%s"
                  }
                }
                """.formatted(id, role, status, active, deleted, eligibleAdmin, permsJson, Instant.now()));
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
}
