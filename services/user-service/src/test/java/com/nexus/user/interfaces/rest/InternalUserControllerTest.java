package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.WalletService;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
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

    @BeforeEach
    void setUp() {
        InternalUserController controller = new InternalUserController(walletService, reputationService);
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

        mockMvc.perform(post("/api/v1/internal/events")
                        .header("X-Internal-Token", "nexus-internal-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(envelope)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.handled").value(true))
                .andExpect(jsonPath("$.data.auctionId").value("AUC-5001"));

        verify(reputationService).applyAuctionTimeoutPenalty(
                eq(winnerId), eq(10), eq("AUC-5001"), eq("Quá hạn thanh toán 24h"));
    }
}
