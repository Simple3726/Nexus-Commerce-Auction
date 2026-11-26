package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreJpaEntity;
import com.nexus.user.infrastructure.persistence.StoreJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.UserJpaEntity;
import com.nexus.user.infrastructure.persistence.UserJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class InternalUserControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @Mock
    private WalletService walletService;

    @Mock
    private ReputationService reputationService;

    @Mock
    private org.springframework.core.env.Environment environment;

    @Mock
    private UserJpaRepository userJpaRepository;

    @Mock
    private StoreJpaRepository storeJpaRepository;

    @Mock
    private StoreRegistrationJpaRepository storeRegistrationJpaRepository;

    @Mock
    private SellerRegistrationJpaRepository sellerRegistrationJpaRepository;

    @BeforeEach
    void setUp() {
        InternalUserController controller = new InternalUserController(
                walletService, reputationService, environment, userJpaRepository);
        controller.setStoreJpaRepository(storeJpaRepository);
        controller.setStoreRegistrationJpaRepository(storeRegistrationJpaRepository);
        controller.setSellerRegistrationJpaRepository(sellerRegistrationJpaRepository);
        ReflectionTestUtils.setField(controller, "internalToken", "nexus-internal-secret-token");
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/internal/wallets/escrow succeeds with valid X-Internal-Token")
    void processWalletEscrow_validToken_returnsOk() throws Exception {
        UUID userId = UUID.randomUUID();
        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("CREDIT_SELLER")
                .amount(new BigDecimal("250000.00"))
                .referenceId("ORD-7701")
                .referenceType("ESCROW_RELEASE")
                .build();

        WalletEscrowResponse resp = WalletEscrowResponse.builder()
                .transactionId(UUID.randomUUID())
                .walletId(UUID.randomUUID())
                .userId(userId)
                .walletType("SELLER")
                .operation("CREDIT_SELLER")
                .referenceId("ORD-7701")
                .referenceType("ESCROW_RELEASE")
                .amount(new BigDecimal("250000.00"))
                .balanceBefore(BigDecimal.ZERO)
                .balanceAfter(new BigDecimal("250000.00"))
                .holdBalance(BigDecimal.ZERO)
                .availableBalance(new BigDecimal("250000.00"))
                .status("COMPLETED")
                .idempotentReplay(false)
                .processedAt(Instant.now())
                .build();

        when(walletService.processEscrowOperation(any(WalletEscrowRequest.class))).thenReturn(resp);

        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.walletType").value("SELLER"))
                .andExpect(jsonPath("$.data.referenceId").value("ORD-7701"));
    }

    @Test
    @DisplayName("POST /api/v1/internal/wallets/escrow rejects missing X-Internal-Token with 403")
    void processWalletEscrow_missingToken_returnsForbidden() throws Exception {
        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(UUID.randomUUID())
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("100000.00"))
                .referenceId("ORD-7702")
                .build();

        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/internal/events handles auction.payment.timeout.v1 and triggers reputation penalty")
    void consumeInternalEvent_auctionPaymentTimeout_appliesPenalty() throws Exception {
        UUID winnerId = UUID.randomUUID();
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "AUC-5001",
                        "penaltyPoints", 10,
                        "reason", "Quá hạn thanh toán 24h"
                )
        );

        when(reputationService.applyAuctionTimeoutPenalty(any(), anyInt(), any(), any())).thenReturn(true);

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.handled").value(true))
                .andExpect(jsonPath("$.data.applied").value(true))
                .andExpect(jsonPath("$.data.auctionId").value("AUC-5001"));

        verify(reputationService).applyAuctionTimeoutPenalty(
                eq(winnerId), eq(10), eq("AUC-5001"), eq("Quá hạn thanh toán 24h"));
    }

    @Test
    @DisplayName("Actual Producer Contract: When penaltyPoints is omitted in payload, defaults strictly to 10 points")
    void consumeInternalEvent_actualProducerPayloadWithoutPenaltyPoints_defaultsTo10Points() throws Exception {
        UUID winnerId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        // Exact structure produced by AuctionPaymentTimeoutJob and OutboxRelayJob (no penaltyPoints field)
        Map<String, Object> envelope = Map.of(
                "eventId", UUID.randomUUID().toString(),
                "eventType", "auction.payment.timeout.v1",
                "sourceService", "auction-service",
                "payload", Map.of(
                        "auctionId", auctionId.toString(),
                        "productId", UUID.randomUUID().toString(),
                        "skuId", UUID.randomUUID().toString(),
                        "sellerId", UUID.randomUUID().toString(),
                        "winnerId", winnerId.toString(),
                        "finalPrice", 250000,
                        "reservationId", "RES-5001",
                        "paymentDeadlineAt", "2026-11-12T10:00:00Z",
                        "timedOutAt", "2026-11-12T10:05:00Z"
                )
        );

        when(reputationService.applyAuctionTimeoutPenalty(any(), anyInt(), any(), any())).thenReturn(true);

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.handled").value(true))
                .andExpect(jsonPath("$.data.applied").value(true))
                .andExpect(jsonPath("$.data.auctionId").value(auctionId.toString()));

        verify(reputationService).applyAuctionTimeoutPenalty(
                eq(winnerId), eq(10), eq(auctionId.toString()), contains("Vi phạm nghĩa vụ thanh toán"));
    }

    @Test
    @DisplayName("POST /api/v1/internal/events rejects missing X-Internal-Token with 403")
    void consumeInternalEvent_missingToken_returnsForbidden() throws Exception {
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of("winnerId", UUID.randomUUID().toString())
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/internal/events rejects invalid X-Internal-Token with 403")
    void consumeInternalEvent_invalidToken_returnsForbidden() throws Exception {
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of("winnerId", UUID.randomUUID().toString())
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "wrong-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/internal/events handles duplicate delivery idempotently with applied: false")
    void consumeInternalEvent_duplicateDelivery_returnsAppliedFalse() throws Exception {
        UUID winnerId = UUID.randomUUID();
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "AUC-DUP-1",
                        "penaltyPoints", 10
                )
        );

        when(reputationService.applyAuctionTimeoutPenalty(any(), anyInt(), any(), any())).thenReturn(false);

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.handled").value(true))
                .andExpect(jsonPath("$.data.applied").value(false))
                .andExpect(jsonPath("$.data.auctionId").value("AUC-DUP-1"));
    }

    @Test
    @DisplayName("BR-14: POST /api/v1/internal/events rejects caller-specified invalid penalty points (e.g. 250) with 400")
    void consumeInternalEvent_invalidPenaltyPoints_returnsBadRequest() throws Exception {
        UUID winnerId = UUID.randomUUID();
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "AUC-5002",
                        "penaltyPoints", 250
                )
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("Safety: POST /api/v1/internal/events rejects mismatch between winnerId and userId with 400")
    void consumeInternalEvent_conflictingUserIds_returnsBadRequest() throws Exception {
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", UUID.randomUUID().toString(),
                        "userId", UUID.randomUUID().toString(),
                        "auctionId", "AUC-5003"
                )
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("Safety: POST /api/v1/internal/events rejects missing or UNKNOWN auctionId with 400")
    void consumeInternalEvent_missingAuctionId_returnsBadRequest() throws Exception {
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", UUID.randomUUID().toString(),
                        "auctionId", "UNKNOWN"
                )
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("POST /api/v1/internal/events returns handled: false for unsupported or loose event types")
    void consumeInternalEvent_unsupportedEventType_returnsHandledFalse() throws Exception {
        Map<String, Object> envelope = Map.of(
                "eventType", "some.other.payment.timeout.v2",
                "payload", Map.of("winnerId", UUID.randomUUID().toString())
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.handled").value(false));
    }

    @Test
    @DisplayName("BR-14: POST /api/v1/internal/events rejects negative penalty points (e.g. -10) with 400")
    void consumeInternalEvent_negativePenaltyPoints_returnsBadRequest() throws Exception {
        UUID winnerId = UUID.randomUUID();
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "AUC-5002",
                        "penaltyPoints", -10
                )
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("Safety: POST /api/v1/internal/events rejects non-canonical auctionId (e.g. AUC%5001) with 400")
    void consumeInternalEvent_nonCanonicalAuctionId_returnsBadRequest() throws Exception {
        UUID winnerId = UUID.randomUUID();
        Map<String, Object> envelope = Map.of(
                "eventType", "auction.payment.timeout.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "AUC%5001",
                        "penaltyPoints", 10
                )
        );

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("Security: validateConfiguration fails closed in prod/staging with default token")
    void validateConfiguration_inProdWithDefaultToken_throwsIllegalStateException() {
        when(environment.matchesProfiles("prod")).thenReturn(true);
        InternalUserController controller = new InternalUserController(walletService, reputationService, environment);
        ReflectionTestUtils.setField(controller, "internalToken", "nexus-internal-secret-token");

        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, controller::validateConfiguration);
    }

    @Test
    @DisplayName("Security: validateConfiguration fails closed in production profile with default token")
    void validateConfiguration_inProductionProfileWithDefaultToken_throwsIllegalStateException() {
        when(environment.matchesProfiles("prod")).thenReturn(false);
        when(environment.matchesProfiles("production")).thenReturn(true);
        InternalUserController controller = new InternalUserController(walletService, reputationService, environment);
        ReflectionTestUtils.setField(controller, "internalToken", "nexus-internal-secret-token");

        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, controller::validateConfiguration);
    }

    @Test
    @DisplayName("Security: validateConfiguration fails closed in staging profile with default token")
    void validateConfiguration_inStagingProfileWithDefaultToken_throwsIllegalStateException() {
        when(environment.matchesProfiles("prod")).thenReturn(false);
        when(environment.matchesProfiles("production")).thenReturn(false);
        when(environment.matchesProfiles("staging")).thenReturn(true);
        InternalUserController controller = new InternalUserController(walletService, reputationService, environment);
        ReflectionTestUtils.setField(controller, "internalToken", "nexus-internal-secret-token");

        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class, controller::validateConfiguration);
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/{id}/contact returns email and fullName with valid X-Internal-Token")
    void getUserContact_succeedsWithValidToken() throws Exception {
        UUID userId = UUID.randomUUID();
        UserJpaEntity entity = UserJpaEntity.builder()
                .id(userId)
                .email("buyer@nexus.vn")
                .fullName("Nguyen Van A")
                .role("BUYER")
                .build();
        when(userJpaRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(java.util.Optional.of(entity));

        mockMvc.perform(get("/api/v1/internal/users/{userId}/contact", userId)
                        .header("X-Internal-Token", "nexus-internal-secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("buyer@nexus.vn"))
                .andExpect(jsonPath("$.data.fullName").value("Nguyen Van A"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/{id}/contact rejects missing X-Internal-Token with 403")
    void getUserContact_rejectsMissingToken() throws Exception {
        mockMvc.perform(get("/api/v1/internal/users/{userId}/contact", UUID.randomUUID()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/internal/wallets/{userId}/balance returns wallet balance with valid X-Internal-Token")
    void getWalletBalance_validToken_returnsOk() throws Exception {
        UUID userId = UUID.randomUUID();
        WalletResponse walletResponse = WalletResponse.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type("BUYER")
                .currency("VND")
                .balance(new BigDecimal("3500000.00"))
                .holdBalance(new BigDecimal("300000.00"))
                .availableBalance(new BigDecimal("3200000.00"))
                .status("ACTIVE")
                .build();
        when(walletService.getWalletByType(userId, "BUYER")).thenReturn(walletResponse);

        mockMvc.perform(get("/api/v1/internal/wallets/{userId}/balance", userId)
                        .param("type", "BUYER")
                        .header("X-Internal-Token", "nexus-internal-secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.balance").value(3500000.00))
                .andExpect(jsonPath("$.data.holdBalance").value(300000.00))
                .andExpect(jsonPath("$.data.availableBalance").value(3200000.00))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/wallets/{userId}/balance rejects missing X-Internal-Token with 403")
    void getWalletBalance_missingToken_returnsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/internal/wallets/{userId}/balance", UUID.randomUUID()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/sellers/batch rejects missing X-Internal-Token with 403")
    void getSellerProfilesBatch_missingToken_returnsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/internal/users/sellers/batch")
                        .param("sellerIds", UUID.randomUUID().toString()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/sellers/batch resolves store name precedence across stores, registrations, alias, and fullName")
    void getSellerProfilesBatch_resolvesPrecedenceAndDeduplicates() throws Exception {
        UUID sellerWithStore = UUID.randomUUID();
        UUID sellerWithStoreReg = UUID.randomUUID();
        UUID sellerWithSellerReg = UUID.randomUUID();
        UUID sellerWithAliasOnly = UUID.randomUUID();
        UUID sellerWithFullNameOnly = UUID.randomUUID();

        UserJpaEntity uStore = UserJpaEntity.builder().id(sellerWithStore).fullName("Owner One").alias("owner1").build();
        UserJpaEntity uStoreReg = UserJpaEntity.builder().id(sellerWithStoreReg).fullName("Owner Two").build();
        UserJpaEntity uSellerReg = UserJpaEntity.builder().id(sellerWithSellerReg).fullName("Owner Three").build();
        UserJpaEntity uAlias = UserJpaEntity.builder().id(sellerWithAliasOnly).fullName("Owner Four").alias("Audio Pro").build();
        UserJpaEntity uFullName = UserJpaEntity.builder().id(sellerWithFullNameOnly).fullName("Nguyễn Văn Năm").build();

        StoreJpaEntity store = StoreJpaEntity.builder()
                .sellerId(sellerWithStore).name("Nexus Luxury Store").status("ACTIVE").build();
        StoreRegistrationJpaEntity storeReg = StoreRegistrationJpaEntity.builder()
                .userId(sellerWithStoreReg).storeName("Reg Store Alpha").build();
        SellerRegistrationJpaEntity sellerReg = SellerRegistrationJpaEntity.builder()
                .userId(sellerWithSellerReg).storeName("Legacy Seller Shop").build();

        when(userJpaRepository.findAllById(any()))
                .thenReturn(java.util.List.of(uStore, uStoreReg, uSellerReg, uAlias, uFullName));
        when(storeJpaRepository.findBySellerIdIn(any()))
                .thenReturn(java.util.List.of(store));
        when(storeRegistrationJpaRepository.findByUserIdInOrderByCreatedAtDesc(any()))
                .thenReturn(java.util.List.of(storeReg));
        when(sellerRegistrationJpaRepository.findByUserIdInOrderByCreatedAtDesc(any()))
                .thenReturn(java.util.List.of(sellerReg));

        mockMvc.perform(get("/api/v1/internal/users/sellers/batch")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .param("sellerIds",
                                sellerWithStore.toString(),
                                sellerWithStore.toString(),
                                sellerWithStoreReg.toString(),
                                sellerWithSellerReg.toString(),
                                sellerWithAliasOnly.toString(),
                                sellerWithFullNameOnly.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.length()").value(5))
                .andExpect(jsonPath("$.data[0].sellerId").value(sellerWithStore.toString()))
                .andExpect(jsonPath("$.data[0].storeName").value("Nexus Luxury Store"))
                .andExpect(jsonPath("$.data[0].sellerName").value("Nexus Luxury Store"))
                .andExpect(jsonPath("$.data[0].storeStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.data[1].storeName").value("Reg Store Alpha"))
                .andExpect(jsonPath("$.data[1].sellerName").value("Reg Store Alpha"))
                .andExpect(jsonPath("$.data[2].storeName").value("Legacy Seller Shop"))
                .andExpect(jsonPath("$.data[2].sellerName").value("Legacy Seller Shop"))
                .andExpect(jsonPath("$.data[3].sellerName").value("Audio Pro"))
                .andExpect(jsonPath("$.data[4].sellerName").value("Nguyễn Văn Năm"));
    }

    @Test
    @DisplayName("POST /api/v1/internal/events handles auction.settled.v1 idempotently")
    void consumeInternalEvent_auctionSettled_reconcilesAuctionWins() throws Exception {
        UUID winnerId = UUID.randomUUID();
        UserJpaEntity buyer = UserJpaEntity.builder()
                .id(winnerId)
                .fullName("Test Buyer")
                .email("buyer@example.test")
                .role("BUYER")
                .status("ACTIVE")
                .auctionsWon(0)
                .totalTx(0)
                .reputationScore(100)
                .build();

        com.nexus.user.application.port.AuctionStatsClientPort statsClient =
                org.mockito.Mockito.mock(com.nexus.user.application.port.AuctionStatsClientPort.class);
        InternalUserController ctrlWithStats = new InternalUserController(
                walletService, reputationService, environment, userJpaRepository);
        ctrlWithStats.setAuctionStatsClient(statsClient);
        ReflectionTestUtils.setField(ctrlWithStats, "internalToken", "nexus-internal-secret-token");
        MockMvc customMvc = MockMvcBuilders.standaloneSetup(ctrlWithStats)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        when(userJpaRepository.findByIdAndDeletedAtIsNull(winnerId)).thenReturn(java.util.Optional.of(buyer));
        when(statsClient.getUserAuctionStats(winnerId)).thenReturn(java.util.Optional.of(
                new com.nexus.user.application.port.AuctionStatsClientPort.UserAuctionStatsSnapshot(winnerId, 2, 4, true)
        ));

        Map<String, Object> envelope = Map.of(
                "eventType", "auction.settled.v1",
                "payload", Map.of(
                        "winnerId", winnerId.toString(),
                        "auctionId", "auc-1001"
                )
        );

        customMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.handled").value(true))
                .andExpect(jsonPath("$.data.applied").value(true));

        verify(userJpaRepository).save(org.mockito.ArgumentMatchers.argThat(u -> u.getAuctionsWon() == 2));
    }
}
