package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class WalletControllerTest {

    private MockMvc mockMvc;

    @Mock
    private WalletService walletService;

    @Mock
    private VnPayProperties vnPayProperties;

    private UUID userId;
    private Authentication auth;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        Jwt jwt = Jwt.withTokenValue("mock-access-token")
                .header("alg", "none")
                .claim("sub", userId.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        auth = new JwtAuthenticationToken(jwt);

        WalletController controller = new WalletController(walletService, vnPayProperties);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/wallets/me: returns user's active wallets")
    void getMyWallets_success() throws Exception {
        WalletResponse wallet = WalletResponse.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type("BUYER")
                .currency("VND")
                .balance(new BigDecimal("100000.00"))
                .holdBalance(BigDecimal.ZERO)
                .availableBalance(new BigDecimal("100000.00"))
                .status("ACTIVE")
                .build();

        when(walletService.getMyWallets(userId)).thenReturn(List.of(wallet));

        mockMvc.perform(get("/api/v1/wallets/me")
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].type").value("BUYER"))
                .andExpect(jsonPath("$.data[0].balance").value(100000.00));
    }

    @Test
    @DisplayName("POST /api/v1/wallets/top-up: returns VNPay checkout URL")
    void initiateTopUp_success() throws Exception {
        TopUpRequest request = new TopUpRequest(new BigDecimal("50000.00"), "BUYER", "NCB");

        TopUpInitiateResponse response = TopUpInitiateResponse.builder()
                .paymentUrl("https://sandbox.vnpayment.vn/pay?token=xyz")
                .txnRef("TOPUP_123456")
                .amount(new BigDecimal("50000.00"))
                .walletType("BUYER")
                .build();

        when(walletService.initiateTopUp(eq(userId), any(), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/wallets/top-up")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.paymentUrl").value("https://sandbox.vnpayment.vn/pay?token=xyz"))
                .andExpect(jsonPath("$.data.txnRef").value("TOPUP_123456"));
    }

    @Test
    @DisplayName("GET /api/v1/wallets/vnpay-ipn: processes IPN callback and returns RspCode")
    void handleVnPayIpn() throws Exception {
        when(walletService.processVnpayIpn(any())).thenReturn(VnPayIpnResponse.success());

        mockMvc.perform(get("/api/v1/wallets/vnpay-ipn")
                        .param("vnp_TxnRef", "TOPUP_123456")
                        .param("vnp_ResponseCode", "00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.RspCode").value("00"))
                .andExpect(jsonPath("$.Message").value("Confirm Success"));
    }

    @Test
    @DisplayName("POST /api/v1/wallets/withdraw/request-otp: sends withdrawal OTP challenge")
    void requestWithdrawalOtp_success() throws Exception {
        WithdrawRequest request = new WithdrawRequest("BUYER", new BigDecimal("250000.00"), "VCB", "0123456789", "NGUYEN VAN A");
        WithdrawOtpInitiateResponse response = WithdrawOtpInitiateResponse.builder()
                .walletType("BUYER")
                .maskedEmail("bu***@example.com")
                .amount(new BigDecimal("250000.00"))
                .bankCode("VCB")
                .bankAccountNumber("0123456789")
                .bankAccountHolder("NGUYEN VAN A")
                .expiresInSeconds(300)
                .resendCooldownSeconds(60)
                .build();

        when(walletService.requestWithdrawalOtp(eq(userId), any(WithdrawRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/wallets/withdraw/request-otp")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.maskedEmail").value("bu***@example.com"))
                .andExpect(jsonPath("$.data.expiresInSeconds").value(300));
    }

    @Test
    @DisplayName("POST /api/v1/wallets/withdraw/verify-otp: verifies 6-digit OTP and returns COMPLETED payout")
    void verifyWithdrawalOtp_success() throws Exception {
        VerifyWithdrawOtpRequest request = new VerifyWithdrawOtpRequest("BUYER", "654321");
        PayoutResponse response = PayoutResponse.builder()
                .id(UUID.randomUUID())
                .walletType("BUYER")
                .amount(new BigDecimal("250000.00"))
                .status("COMPLETED")
                .providerPayoutRef("WDR-AB12CD34")
                .build();

        when(walletService.verifyWithdrawalOtp(eq(userId), any(VerifyWithdrawOtpRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/wallets/withdraw/verify-otp")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.providerPayoutRef").value("WDR-AB12CD34"));
    }

    @Test
    @DisplayName("POST /api/v1/wallets/withdraw/resend-otp: resends OTP email")
    void resendWithdrawalOtp_success() throws Exception {
        WithdrawOtpInitiateResponse response = WithdrawOtpInitiateResponse.builder()
                .walletType("BUYER")
                .maskedEmail("bu***@example.com")
                .amount(new BigDecimal("250000.00"))
                .expiresInSeconds(300)
                .resendCooldownSeconds(60)
                .build();

        when(walletService.resendWithdrawalOtp(userId, "BUYER")).thenReturn(response);

        mockMvc.perform(post("/api/v1/wallets/withdraw/resend-otp")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"walletType\":\"BUYER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.resendCooldownSeconds").value(60));
    }

    @Test
    @DisplayName("PageJsonConfig.PageSerializer serializes PageImpl without warning while preserving top-level and nested page fields")
    void pageSerializer_preservesTopLevelAndNestedFields() throws Exception {
        com.fasterxml.jackson.databind.module.SimpleModule module = new com.fasterxml.jackson.databind.module.SimpleModule();
        module.addSerializer(org.springframework.data.domain.Page.class, new com.nexus.user.infrastructure.config.PageJsonConfig.PageSerializer());
        ObjectMapper customMapper = new ObjectMapper().registerModule(module);

        WalletTransactionResponse tx = WalletTransactionResponse.builder()
                .id(UUID.randomUUID())
                .walletId(UUID.randomUUID())
                .referenceId("REF-001")
                .referenceType("TOP_UP")
                .amount(new BigDecimal("100000.00"))
                .direction("CREDIT")
                .status("COMPLETED")
                .build();
        org.springframework.data.domain.Page<WalletTransactionResponse> page =
                new org.springframework.data.domain.PageImpl<>(
                        List.of(tx),
                        org.springframework.data.domain.PageRequest.of(0, 20),
                        1
                );

        String json = customMapper.writeValueAsString(page);
        com.fasterxml.jackson.databind.JsonNode root = customMapper.readTree(json);

        org.assertj.core.api.Assertions.assertThat(root.path("content").isArray()).isTrue();
        org.assertj.core.api.Assertions.assertThat(root.path("content").size()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(root.path("totalElements").asLong()).isEqualTo(1L);
        org.assertj.core.api.Assertions.assertThat(root.path("totalPages").asInt()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(root.path("number").asInt()).isEqualTo(0);
        org.assertj.core.api.Assertions.assertThat(root.path("size").asInt()).isEqualTo(20);
        org.assertj.core.api.Assertions.assertThat(root.path("page").path("totalElements").asLong()).isEqualTo(1L);
        org.assertj.core.api.Assertions.assertThat(root.path("page").path("totalPages").asInt()).isEqualTo(1);
    }
}

