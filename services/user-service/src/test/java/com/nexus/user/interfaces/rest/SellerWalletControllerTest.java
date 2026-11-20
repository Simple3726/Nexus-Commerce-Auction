package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.WalletService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SellerWalletControllerTest {

    private MockMvc mockMvc;

    @Mock
    private WalletService walletService;

    private UUID userId;
    private Authentication auth;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        Jwt jwt = Jwt.withTokenValue("mock-seller-token")
                .header("alg", "none")
                .claim("sub", userId.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        auth = new JwtAuthenticationToken(jwt);

        SellerWalletController controller = new SellerWalletController(walletService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/seller/wallet/withdraw/request-otp forces SELLER walletType")
    void requestSellerWithdrawalOtp_forcesSellerType() throws Exception {
        WithdrawRequest request = new WithdrawRequest("BUYER", new BigDecimal("500000.00"), "MB", "9876543210", "TRAN VAN B");
        WithdrawOtpInitiateResponse response = WithdrawOtpInitiateResponse.builder()
                .walletType("SELLER")
                .maskedEmail("se***@example.com")
                .amount(new BigDecimal("500000.00"))
                .expiresInSeconds(300)
                .resendCooldownSeconds(60)
                .build();

        when(walletService.requestWithdrawalOtp(eq(userId), any(WithdrawRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/seller/wallet/withdraw/request-otp")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.walletType").value("SELLER"));

        ArgumentCaptor<WithdrawRequest> captor = ArgumentCaptor.forClass(WithdrawRequest.class);
        verify(walletService).requestWithdrawalOtp(eq(userId), captor.capture());
        assertThat(captor.getValue().walletType()).isEqualTo("SELLER");
    }

    @Test
    @DisplayName("POST /api/v1/seller/wallet/withdraw/verify-otp forces SELLER walletType")
    void verifySellerWithdrawalOtp_forcesSellerType() throws Exception {
        VerifyWithdrawOtpRequest request = new VerifyWithdrawOtpRequest("BUYER", "654321");
        PayoutResponse response = PayoutResponse.builder()
                .id(UUID.randomUUID())
                .walletType("SELLER")
                .amount(new BigDecimal("500000.00"))
                .status("COMPLETED")
                .providerPayoutRef("WDR-99887766")
                .build();

        when(walletService.verifyWithdrawalOtp(eq(userId), any(VerifyWithdrawOtpRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/seller/wallet/withdraw/verify-otp")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        ArgumentCaptor<VerifyWithdrawOtpRequest> captor = ArgumentCaptor.forClass(VerifyWithdrawOtpRequest.class);
        verify(walletService).verifyWithdrawalOtp(eq(userId), captor.capture());
        assertThat(captor.getValue().walletType()).isEqualTo("SELLER");
        assertThat(captor.getValue().otpCode()).isEqualTo("654321");
    }

    @Test
    @DisplayName("POST /api/v1/seller/wallet/withdraw/resend-otp delegates with SELLER walletType")
    void resendSellerWithdrawalOtp_success() throws Exception {
        WithdrawOtpInitiateResponse response = WithdrawOtpInitiateResponse.builder()
                .walletType("SELLER")
                .maskedEmail("se***@example.com")
                .expiresInSeconds(300)
                .resendCooldownSeconds(60)
                .build();

        when(walletService.resendWithdrawalOtp(userId, "SELLER")).thenReturn(response);

        mockMvc.perform(post("/api/v1/seller/wallet/withdraw/resend-otp")
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.walletType").value("SELLER"));
    }
}
