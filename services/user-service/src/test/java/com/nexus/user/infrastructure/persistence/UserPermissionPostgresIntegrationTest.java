package com.nexus.user.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.AdminUpdateUserRequest;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.UserPermissionServiceImpl;
import com.nexus.user.application.service.UserService;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "nexus.internal.token=it-secret-user-token",
                "spring.task.scheduling.enabled=false",
                "nexus.outbox.relay-enabled=false"
        }
)
class UserPermissionPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserPermissionService userPermissionService;

    @Autowired
    private UserService userService;

    @Autowired
    private JwtIssuer jwtIssuer;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    private final List<UUID> createdUserIds = new ArrayList<>();

    @AfterEach
    void cleanupTestUsers() {
        for (UUID uid : createdUserIds) {
            jdbcTemplate.update("DELETE FROM user_svc.admin_audit_logs WHERE target_id = ?", uid.toString());
            jdbcTemplate.update("DELETE FROM user_svc.user_permissions WHERE user_id = ?", uid);
            jdbcTemplate.update("DELETE FROM user_svc.users WHERE id = ?", uid);
        }
        createdUserIds.clear();
        // Ensure V5 root admin bootstrap grant remains intact after tests that mutate it.
        jdbcTemplate.update(
                "UPDATE user_svc.users SET role = 'ADMIN', status = 'ACTIVE', active = TRUE, deleted_at = NULL WHERE id = ?",
                UserPermissionServiceImpl.V5_ROOT_ADMIN_ID
        );
    }

    private UUID insertUser(String email, String role, String status, boolean active) {
        UUID id = UUID.randomUUID();
        createdUserIds.add(id);
        jdbcTemplate.update(
                """
                INSERT INTO user_svc.users (id, full_name, email, password_hash, role, status, active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                """,
                id, "Test " + role, email, passwordEncoder.encode("Secret123@"), role, status, active
        );
        return id;
    }

    private User loadDomainUser(UUID userId, String email, String role) {
        return User.builder()
                .id(userId)
                .fullName("Actor " + role)
                .email(email)
                .role(role)
                .status("ACTIVE")
                .active(true)
                .build();
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    @Test
    void bootstrapAndDbConstraints_v15OnlyGrantsManageToV5RootAdmin_andRejectsIllegalRows() {
        UserPermissionService.BootstrapStatus bootstrap = userPermissionService.verifyBootstrapGovernanceState();
        assertThat(bootstrap.rootAdminEligible()).isTrue();
        assertThat(bootstrap.bootstrapManagePermissionActive()).isTrue();

        // V5 root admin receives ONLY USER_PERMISSION_MANAGE from bootstrap, never DISPUTE_ASSIGN.
        var rootAuth = userPermissionService.getInternalAuthorizationSnapshot(UserPermissionServiceImpl.V5_ROOT_ADMIN_ID);
        assertThat(rootAuth.permissions()).containsExactly("USER_PERMISSION_MANAGE");

        Integer bootstrapAuditCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_audit_logs WHERE action = 'ADMIN_PERMISSION_BOOTSTRAPPED' AND target_id = ?",
                Integer.class,
                UserPermissionServiceImpl.V5_ROOT_ADMIN_ID.toString()
        );
        assertThat(bootstrapAuditCount).isEqualTo(1);

        // New unrelated active ADMIN receives ZERO automatic permissions.
        UUID otherAdmin = insertUser("other-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);
        assertThat(userPermissionService.getInternalAuthorizationSnapshot(otherAdmin).permissions()).isEmpty();

        // DB constraint blocks ADMIN_GRANT self-grant even if bypassing Java layer.
        assertThatThrownBy(() -> jdbcTemplate.update(
                """
                INSERT INTO user_svc.user_permissions (id, user_id, permission_code, status, grant_source, granted_by)
                VALUES (gen_random_uuid(), ?, 'DISPUTE_ASSIGN', 'ACTIVE', 'ADMIN_GRANT', ?)
                """,
                otherAdmin, otherAdmin
        )).isInstanceOf(DataIntegrityViolationException.class);

        // DB constraint blocks SYSTEM_BOOTSTRAP for DISPUTE_ASSIGN.
        assertThatThrownBy(() -> jdbcTemplate.update(
                """
                INSERT INTO user_svc.user_permissions (id, user_id, permission_code, status, grant_source, granted_by)
                VALUES (gen_random_uuid(), ?, 'DISPUTE_ASSIGN', 'ACTIVE', 'SYSTEM_BOOTSTRAP', ?)
                """,
                otherAdmin, otherAdmin
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void flywayUpgradeV14ToV15_preservesLegacyUsers_andFailsClosedWhenV5RootMissingOrSuspended() throws Exception {
        try (PostgreSQLContainer<?> isolatedPg = new PostgreSQLContainer<>("postgres:16-alpine")) {
            isolatedPg.start();
            try (Connection conn = DriverManager.getConnection(
                    isolatedPg.getJdbcUrl(), isolatedPg.getUsername(), isolatedPg.getPassword());
                 Statement st = conn.createStatement()) {
                st.execute("CREATE SCHEMA IF NOT EXISTS user_svc;");
            }

            // Case 1: Normal upgrade V14 -> V15 preserves existing users & bootstraps V5 root admin.
            Flyway v14 = Flyway.configure()
                    .dataSource(isolatedPg.getJdbcUrl(), isolatedPg.getUsername(), isolatedPg.getPassword())
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .target("14")
                    .load();
            v14.migrate();

            UUID legacyBuyerId = UUID.randomUUID();
            try (Connection conn = DriverManager.getConnection(
                    isolatedPg.getJdbcUrl() + "&currentSchema=user_svc", isolatedPg.getUsername(), isolatedPg.getPassword());
                 var ps = conn.prepareStatement(
                         "INSERT INTO user_svc.users (id, full_name, email, password_hash, role, status, active) VALUES (?, 'Legacy Buyer', 'legacy@nexus.test', 'hash', 'BUYER', 'ACTIVE', TRUE)")) {
                ps.setObject(1, legacyBuyerId);
                ps.executeUpdate();
            }

            Flyway latest = Flyway.configure()
                    .dataSource(isolatedPg.getJdbcUrl(), isolatedPg.getUsername(), isolatedPg.getPassword())
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .load();
            latest.migrate();

            try (Connection conn = DriverManager.getConnection(
                    isolatedPg.getJdbcUrl() + "&currentSchema=user_svc", isolatedPg.getUsername(), isolatedPg.getPassword());
                 Statement st = conn.createStatement()) {
                var buyerRs = st.executeQuery("SELECT COUNT(*) FROM user_svc.users WHERE id = '" + legacyBuyerId + "'");
                assertThat(buyerRs.next()).isTrue();
                assertThat(buyerRs.getInt(1)).isEqualTo(1);

                var permRs = st.executeQuery("SELECT user_id::text, permission_code FROM user_svc.user_permissions WHERE status = 'ACTIVE'");
                assertThat(permRs.next()).isTrue();
                assertThat(permRs.getString(1)).isEqualTo(UserPermissionServiceImpl.V5_ROOT_ADMIN_ID.toString());
                assertThat(permRs.getString(2)).isEqualTo("USER_PERMISSION_MANAGE");
                assertThat(permRs.next()).isFalse();
            }
        }

        // Case 2: Fresh container where V5 root admin is SUSPENDED before V15 -> ZERO permissions seeded (no fallback!).
        try (PostgreSQLContainer<?> suspendedRootPg = new PostgreSQLContainer<>("postgres:16-alpine")) {
            suspendedRootPg.start();
            try (Connection conn = DriverManager.getConnection(
                    suspendedRootPg.getJdbcUrl(), suspendedRootPg.getUsername(), suspendedRootPg.getPassword());
                 Statement st = conn.createStatement()) {
                st.execute("CREATE SCHEMA IF NOT EXISTS user_svc;");
            }

            Flyway.configure()
                    .dataSource(suspendedRootPg.getJdbcUrl(), suspendedRootPg.getUsername(), suspendedRootPg.getPassword())
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .target("14")
                    .load()
                    .migrate();

            UUID backupAdmin = UUID.randomUUID();
            try (Connection conn = DriverManager.getConnection(
                    suspendedRootPg.getJdbcUrl() + "&currentSchema=user_svc", suspendedRootPg.getUsername(), suspendedRootPg.getPassword());
                 Statement st = conn.createStatement()) {
                st.execute("UPDATE user_svc.users SET status = 'SUSPENDED', active = FALSE WHERE id = '" + UserPermissionServiceImpl.V5_ROOT_ADMIN_ID + "'");
                st.execute("INSERT INTO user_svc.users (id, full_name, email, password_hash, role, status, active) VALUES ('" + backupAdmin + "', 'Other Admin', 'other@nexus.test', 'hash', 'ADMIN', 'ACTIVE', TRUE)");
            }

            Flyway.configure()
                    .dataSource(suspendedRootPg.getJdbcUrl(), suspendedRootPg.getUsername(), suspendedRootPg.getPassword())
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();

            try (Connection conn = DriverManager.getConnection(
                    suspendedRootPg.getJdbcUrl() + "&currentSchema=user_svc", suspendedRootPg.getUsername(), suspendedRootPg.getPassword());
                 Statement st = conn.createStatement()) {
                var rs = st.executeQuery("SELECT COUNT(*) FROM user_svc.user_permissions");
                assertThat(rs.next()).isTrue();
                assertThat(rs.getInt(1)).isZero();
            }
        }
    }

    @Test
    void liveHttp_realJwtAndInternalToken_enforcesStaleJwtBlocking_regrant_andAccountLifecycleRevocation() {
        UUID rootId = UserPermissionServiceImpl.V5_ROOT_ADMIN_ID;
        UUID adminTarget = insertUser("target-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);
        UUID secondTarget = insertUser("second-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);

        String rootJwt = jwtIssuer.issue(loadDomainUser(rootId, "adminnexus2@gmail.com", "ADMIN")).accessToken();
        String plainAdminJwt = jwtIssuer.issue(loadDomainUser(adminTarget, "plain@nexus.test", "ADMIN")).accessToken();

        // Plain ADMIN (no USER_PERMISSION_MANAGE) rejected 403 over real HTTP SecurityConfig
        HttpHeaders plainHeaders = new HttpHeaders();
        plainHeaders.setBearerAuth(plainAdminJwt);
        plainHeaders.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<JsonNode> plainResp = restTemplate.exchange(
                url("/api/v1/admin/users/" + secondTarget + "/permissions/dispute-assign"),
                HttpMethod.POST,
                new HttpEntity<>("{}", plainHeaders),
                JsonNode.class
        );
        assertThat(plainResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // V5 root admin grants DISPUTE_ASSIGN to adminTarget via real HTTP POST
        HttpHeaders rootHeaders = new HttpHeaders();
        rootHeaders.setBearerAuth(rootJwt);
        rootHeaders.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<JsonNode> grantResp = restTemplate.exchange(
                url("/api/v1/admin/users/" + adminTarget + "/permissions/dispute-assign"),
                HttpMethod.POST,
                new HttpEntity<>("{\"reason\":\"Lead Dispute Handler\"}", rootHeaders),
                JsonNode.class
        );
        assertThat(grantResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(grantResp.getBody().path("data").path("permissionCode").asText()).isEqualTo("DISPUTE_ASSIGN");

        // Internal API enforces X-Internal-Token (no token -> 401; client JWT -> 401; valid token -> 200)
        ResponseEntity<JsonNode> noTokenInternal = restTemplate.getForEntity(
                url("/api/v1/internal/users/" + adminTarget + "/authorization"),
                JsonNode.class
        );
        assertThat(noTokenInternal.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        HttpHeaders jwtOnlyHeaders = new HttpHeaders();
        jwtOnlyHeaders.setBearerAuth(rootJwt);
        ResponseEntity<JsonNode> jwtInternal = restTemplate.exchange(
                url("/api/v1/internal/users/" + adminTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(jwtOnlyHeaders),
                JsonNode.class
        );
        assertThat(jwtInternal.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        HttpHeaders internalHeaders = new HttpHeaders();
        internalHeaders.set("X-Internal-Token", "it-secret-user-token");
        ResponseEntity<JsonNode> validInternal = restTemplate.exchange(
                url("/api/v1/internal/users/" + adminTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(validInternal.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(validInternal.getBody().path("data").path("eligibleAdmin").asBoolean()).isTrue();
        assertThat(validInternal.getBody().path("data").path("permissions").get(0).asText()).isEqualTo("DISPUTE_ASSIGN");

        // Revoke then re-grant via HTTP -> succeeds & keeps 2 historical records
        ResponseEntity<JsonNode> revokeResp = restTemplate.exchange(
                url("/api/v1/admin/users/" + adminTarget + "/permissions/dispute-assign?reason=ShiftEnd"),
                HttpMethod.DELETE,
                new HttpEntity<>(rootHeaders),
                JsonNode.class
        );
        assertThat(revokeResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(revokeResp.getBody().path("data").path("status").asText()).isEqualTo("REVOKED");

        ResponseEntity<JsonNode> regrantResp = restTemplate.exchange(
                url("/api/v1/admin/users/" + adminTarget + "/permissions/dispute-assign"),
                HttpMethod.POST,
                new HttpEntity<>("{\"reason\":\"Reassigned Lead\"}", rootHeaders),
                JsonNode.class
        );
        assertThat(regrantResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Suspend adminTarget -> automatically revokes DISPUTE_ASSIGN + records audit; Reactivate -> stays REVOKED (AUTH-14)
        userService.updateUser(rootId, adminTarget, new AdminUpdateUserRequest(null, "SUSPENDED"));
        ResponseEntity<JsonNode> suspendedSnap = restTemplate.exchange(
                url("/api/v1/internal/users/" + adminTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(suspendedSnap.getBody().path("data").path("eligibleAdmin").asBoolean()).isFalse();
        assertThat(suspendedSnap.getBody().path("data").path("permissions")).isEmpty();

        userService.updateUser(rootId, adminTarget, new AdminUpdateUserRequest(null, "ACTIVE"));
        ResponseEntity<JsonNode> reactivatedSnap = restTemplate.exchange(
                url("/api/v1/internal/users/" + adminTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(reactivatedSnap.getBody().path("data").path("eligibleAdmin").asBoolean()).isTrue();
        assertThat(reactivatedSnap.getBody().path("data").path("permissions")).isEmpty();

        // Grant to secondTarget, then downgrade role ADMIN -> BUYER -> permissions auto-revoked (AUTH-12)
        userPermissionService.grantDisputeAssign(rootId, secondTarget, "Before downgrade");
        userService.updateUser(rootId, secondTarget, new AdminUpdateUserRequest("BUYER", null));
        ResponseEntity<JsonNode> downgradedSnap = restTemplate.exchange(
                url("/api/v1/internal/users/" + secondTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(downgradedSnap.getBody().path("data").path("role").asText()).isEqualTo("BUYER");
        assertThat(downgradedSnap.getBody().path("data").path("eligibleAdmin").asBoolean()).isFalse();
        assertThat(downgradedSnap.getBody().path("data").path("permissions")).isEmpty();

        // Soft-delete third target with active permission -> revoked & deleted=true, permissions=[] (AUTH-13)
        UUID thirdTarget = insertUser("third-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);
        userPermissionService.grantDisputeAssign(rootId, thirdTarget, "Before delete");
        userService.softDeleteUser(rootId, thirdTarget);
        ResponseEntity<JsonNode> deletedSnap = restTemplate.exchange(
                url("/api/v1/internal/users/" + thirdTarget + "/authorization"),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders),
                JsonNode.class
        );
        assertThat(deletedSnap.getBody().path("data").path("deleted").asBoolean()).isTrue();
        assertThat(deletedSnap.getBody().path("data").path("permissions")).isEmpty();

        // Transaction rollback test: failure inside same DB TX rolls back DISPUTE_ASSIGN insert
        UUID rollbackTarget = insertUser("rollback-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);
        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> {
            userPermissionService.grantDisputeAssign(rootId, rollbackTarget, "Should roll back");
            throw new IllegalStateException("Simulated downstream audit/TX failure");
        })).isInstanceOf(IllegalStateException.class);
        Integer rolledBackRows = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.user_permissions WHERE user_id = ?",
                Integer.class,
                rollbackTarget
        );
        assertThat(rolledBackRows).isZero();

        // AUTH-11: Even if a governance admin still holds their previously minted RS256 Bearer JWT,
        // revoking USER_PERMISSION_MANAGE in DB immediately rejects subsequent requests with 403.
        jdbcTemplate.update(
                "UPDATE user_svc.user_permissions SET status = 'REVOKED', revoked_by = ?, revoked_at = NOW(), revoke_reason = 'Emergency revoke' WHERE user_id = ? AND permission_code = 'USER_PERMISSION_MANAGE' AND status = 'ACTIVE'",
                secondTarget, rootId
        );
        try {
            ResponseEntity<JsonNode> staleJwtResp = restTemplate.exchange(
                    url("/api/v1/admin/users/" + adminTarget + "/permissions/dispute-assign"),
                    HttpMethod.POST,
                    new HttpEntity<>("{\"reason\":\"Should fail immediately\"}", rootHeaders),
                    JsonNode.class
            );
            assertThat(staleJwtResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        } finally {
            jdbcTemplate.update("DELETE FROM user_svc.user_permissions WHERE user_id = ? AND permission_code = 'USER_PERMISSION_MANAGE'", rootId);
            jdbcTemplate.update(
                    """
                    INSERT INTO user_svc.user_permissions (id, user_id, permission_code, status, grant_source, granted_by, granted_at, grant_reason, version)
                    VALUES ('b1000000-0000-4000-8000-000000000001', ?, 'USER_PERMISSION_MANAGE', 'ACTIVE', 'SYSTEM_BOOTSTRAP', ?, NOW(), 'D10 controlled governance bootstrap for V5 root administrator', 0)
                    ON CONFLICT DO NOTHING
                    """,
                    rootId, rootId
            );
        }
    }

    @Test
    void concurrentGrants_withPessimisticLockAndPartialUniqueIndex_allowExactlyOneActiveGrant() throws Exception {
        UUID rootId = UserPermissionServiceImpl.V5_ROOT_ADMIN_ID;
        UUID targetAdmin = insertUser("race-admin-" + UUID.randomUUID() + "@nexus.test", "ADMIN", "ACTIVE", true);

        int threads = 5;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<UserPermissionRecordResponse>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return userPermissionService.grantDisputeAssign(rootId, targetAdmin, "Race #" + idx);
            }));
        }

        assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
        go.countDown();

        int successes = 0;
        int conflicts = 0;
        for (Future<UserPermissionRecordResponse> f : futures) {
            try {
                UserPermissionRecordResponse r = f.get(15, TimeUnit.SECONDS);
                if (r != null && "ACTIVE".equals(r.status())) {
                    successes++;
                }
            } catch (Exception ex) {
                Throwable cause = ex.getCause();
                assertThat(cause).isInstanceOf(BusinessException.class);
                assertThat(((BusinessException) cause).getErrorCode()).isEqualTo(UserErrorCode.USR_PERMISSION_ALREADY_ACTIVE);
                conflicts++;
            }
        }
        pool.shutdownNow();

        assertThat(successes).isEqualTo(1);
        assertThat(conflicts).isEqualTo(threads - 1);

        Integer activeRows = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.user_permissions WHERE user_id = ? AND permission_code = 'DISPUTE_ASSIGN' AND status = 'ACTIVE'",
                Integer.class,
                targetAdmin
        );
        assertThat(activeRows).isEqualTo(1);

        Integer auditRows = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_audit_logs WHERE target_id = ? AND action = 'ADMIN_PERMISSION_GRANTED'",
                Integer.class,
                targetAdmin.toString()
        );
        assertThat(auditRows).isEqualTo(1);
    }
}
