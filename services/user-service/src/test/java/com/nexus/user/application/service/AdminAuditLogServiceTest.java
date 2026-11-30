package com.nexus.user.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.application.dto.AuditLogResponse;
import com.nexus.user.application.dto.EventLogResponse;
import com.nexus.user.application.dto.UserComplianceSummaryResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminAuditLogServiceTest {

    @Mock
    private AdminAuditLogJpaRepository auditLogRepository;

    @Mock
    private UserComplianceLogJpaRepository complianceLogRepository;

    @Mock
    private UserActivityLogJpaRepository activityLogRepository;

    @Mock
    private ReputationHistoryJpaRepository reputationHistoryRepository;

    @Mock
    private StoreRegistrationJpaRepository storeRegistrationRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private JdbcTemplate jdbcTemplate;

    private AdminAuditLogServiceImpl auditLogService;

    @BeforeEach
    void setUp() {
        auditLogService = new AdminAuditLogServiceImpl(
                auditLogRepository,
                complianceLogRepository,
                activityLogRepository,
                reputationHistoryRepository,
                storeRegistrationRepository,
                userRepository,
                jdbcTemplate,
                new ObjectMapper()
        );
    }

    @Test
    @DisplayName("recordAudit computes SHA-256 hash and persists immutable audit entry")
    void recordAudit_computesSha256AndSaves() {
        when(auditLogRepository.save(any(AdminAuditLogJpaEntity.class))).thenAnswer(inv -> {
            AdminAuditLogJpaEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            e.setCreatedAt(Instant.now());
            return e;
        });

        AuditLogResponse response = auditLogService.recordAudit(
                "USER_STATUS_CHANGED",
                "security",
                "ADM-01",
                "Marcus Vance",
                "ADMIN",
                "10.0.14.88",
                "USER",
                "USR-001",
                Map.of("newStatus", "BANNED")
        );

        assertThat(response.action()).isEqualTo("USER_STATUS_CHANGED");
        assertThat(response.sha256()).startsWith("0x");
        assertThat(response.actor().name()).isEqualTo("Marcus Vance");
        verify(auditLogRepository).save(any(AdminAuditLogJpaEntity.class));
    }

    @Test
    @DisplayName("SCRUM-224: recordAudit extracts real client IP from X-Forwarded-For / X-Real-IP instead of 127.0.0.1")
    void recordAudit_whenLoopbackProvidedAndForwardedHeaderPresent_usesForwardedClientIp() {
        when(auditLogRepository.save(any(AdminAuditLogJpaEntity.class))).thenAnswer(inv -> {
            AdminAuditLogJpaEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            e.setCreatedAt(Instant.now());
            return e;
        });

        org.springframework.mock.web.MockHttpServletRequest mockRequest =
                new org.springframework.mock.web.MockHttpServletRequest();
        mockRequest.setRemoteAddr("127.0.0.1");
        mockRequest.addHeader("X-Forwarded-For", "113.161.72.105, 172.18.0.2");
        mockRequest.addHeader("X-Real-IP", "113.161.72.105");
        org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(
                new org.springframework.web.context.request.ServletRequestAttributes(mockRequest)
        );
        try {
            AuditLogResponse response = auditLogService.recordAudit(
                    "WALLET_ESCROW_HOLD_BUYER",
                    "financial",
                    UUID.randomUUID().toString(),
                    "BUYER Wallet Owner",
                    "BUYER",
                    "127.0.0.1",
                    "WALLET_ESCROW",
                    "AUC-001",
                    Map.of("operation", "HOLD_BUYER")
            );
            assertThat(response.ipAddress()).isEqualTo("113.161.72.105");
        } finally {
            org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes();
        }
    }

    @Test
    @DisplayName("getEventLogs maps outbox events with severity and service metadata")
    void getEventLogs_mapsOutboxEvents() {
        Map<String, Object> outboxRow = Map.of(
                "id", UUID.randomUUID().toString(),
                "event_type", "user.reputation.penalty.applied.v1",
                "aggregate_type", "USER",
                "aggregate_id", UUID.randomUUID().toString(),
                "payload_text", "{\"penaltyPoints\":10}",
                "retry_count", 0,
                "created_at", Timestamp.from(Instant.now())
        );
        when(jdbcTemplate.queryForList(anyString(), anyInt())).thenReturn(List.of(outboxRow));
        org.mockito.Mockito.lenient().when(auditLogRepository.findAllByOrderByCreatedAtDesc(any(org.springframework.data.domain.Pageable.class))).thenReturn(List.of());
        org.mockito.Mockito.lenient().when(auditLogRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of());

        List<EventLogResponse> events = auditLogService.getEventLogs(null, null, null, null, 50);

        assertThat(events).hasSize(1);
        assertThat(events.get(0).action()).isEqualTo("user.reputation.penalty.applied.v1");
        assertThat(events.get(0).severity()).isEqualTo("WARN");
    }

    @Test
    @DisplayName("getUserComplianceSummary computes risk metrics and returns compliance & activity trails")
    void getUserComplianceSummary_returnsMetrics() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .email("buyer@nexus.com")
                .fullName("Buyer One")
                .reputationScore(95)
                .status("ACTIVE")
                .build();
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(user));
        when(complianceLogRepository.findByUserIdOrderByCreatedAtDesc(userId)).thenReturn(List.of());
        when(reputationHistoryRepository.findByUserIdOrderByCreatedAtDesc(userId)).thenReturn(List.of());
        when(storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)).thenReturn(Optional.empty());

        UserComplianceSummaryResponse summary = auditLogService.getUserComplianceSummary(userId);

        assertThat(summary.userId()).isEqualTo(userId);
        assertThat(summary.kycDataIntegrity()).isEqualTo("Standard Tier-1 Verified");
        assertThat(summary.multiAccountGraph()).isEqualTo("Negative / Clean");
        assertThat(summary.trustScore()).isEqualTo(95);
        assertThat(summary.items()).isNotEmpty();
    }

    @Test
    @DisplayName("getAuditLogs uses database pagination when no in-memory keyword/action/actor filter is set")
    void getAuditLogs_usesPageableRepositoryQuery() {
        AdminAuditLogJpaEntity entity = AdminAuditLogJpaEntity.builder()
                .id(UUID.randomUUID())
                .action("WALLET_ESCROW_SYNC")
                .category("financial")
                .actorId("SYS-01")
                .actorName("System")
                .actorRole("SYSTEM")
                .ipAddress("127.0.0.1")
                .location("HCMC")
                .payload("{}")
                .sha256Hash("0xabc")
                .createdAt(Instant.now())
                .build();

        when(auditLogRepository.findByCategoryIgnoreCaseOrderByCreatedAtDesc(
                org.mockito.ArgumentMatchers.eq("financial"),
                any(org.springframework.data.domain.Pageable.class)
        )).thenReturn(List.of(entity));

        List<AuditLogResponse> result = auditLogService.getAuditLogs("financial", null, null, null, 25);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).action()).isEqualTo("WALLET_ESCROW_SYNC");
        verify(auditLogRepository).findByCategoryIgnoreCaseOrderByCreatedAtDesc(
                org.mockito.ArgumentMatchers.eq("financial"),
                any(org.springframework.data.domain.Pageable.class)
        );
    }

    @Test
    @DisplayName("getAuditLogs resolves real user fullName instead of UUID or Wallet Owner placeholder")
    void getAuditLogs_resolvesRealUserFullNameForActorAndTarget() {
        UUID sellerId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        AdminAuditLogJpaEntity walletAudit = AdminAuditLogJpaEntity.builder()
                .id(UUID.randomUUID())
                .action("WALLET_ESCROW_CREDIT_SELLER")
                .category("financial")
                .actorId(sellerId.toString())
                .actorName("SELLER Wallet Owner")
                .actorRole("SELLER")
                .ipAddress("10.42.0.1")
                .location("Ho Chi Minh City, VN")
                .targetType("USER")
                .targetId(targetUserId.toString())
                .payload("{\"amount\":250000}")
                .sha256Hash("0x0c160130000000000000000000000000000000000000000000000000000084c1")
                .createdAt(Instant.now())
                .build();

        User seller = User.builder()
                .id(sellerId)
                .fullName("Nguyễn Văn Minh")
                .email("minh@nexus.vn")
                .role("SELLER")
                .build();
        User target = User.builder()
                .id(targetUserId)
                .fullName("Trần Thị Lan")
                .email("lan@nexus.vn")
                .role("BUYER")
                .build();

        when(auditLogRepository.findAllByOrderByCreatedAtDesc(any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(List.of(walletAudit));
        when(userRepository.findAllByIds(any())).thenReturn(List.of(seller, target));

        List<AuditLogResponse> result = auditLogService.getAuditLogs(null, null, null, null, 50);

        assertThat(result).hasSize(1);
        AuditLogResponse item = result.get(0);
        assertThat(item.actor().name()).isEqualTo("Nguyễn Văn Minh");
        assertThat(item.location()).isEqualTo("TP. Hồ Chí Minh, VN");
        @SuppressWarnings("unchecked")
        Map<String, Object> payload = (Map<String, Object>) item.payload();
        assertThat(payload.get("targetName")).isEqualTo("Trần Thị Lan");
    }
}
