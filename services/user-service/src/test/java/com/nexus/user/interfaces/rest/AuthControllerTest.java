package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.AuthService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private AuthService authService;

    private JWKSet jwkSet;

    @BeforeEach
    void setUp() throws Exception {
        // Tạo thử cặp khóa RSA để test JwkSetController
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        var kp = kpg.generateKeyPair();
        RSAKey rsaKey = new RSAKey.Builder((RSAPublicKey) kp.getPublic())
                .privateKey((RSAPrivateKey) kp.getPrivate())
                .keyID("test-key-id")
                .build();
        jwkSet = new JWKSet(rsaKey);

        AuthController authController = new AuthController(authService);
        JwkSetController jwkSetController = new JwkSetController(jwkSet);

        // Standalone MockMvc kèm GlobalExceptionHandler chuẩn của nexus-common
        mockMvc = MockMvcBuilders
                .standaloneSetup(authController, jwkSetController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/auth/register (Step 1) successfully returns HTTP 200 and OTP sent message")
    void register_Success() throws Exception {
        RegisterRequest req = new RegisterRequest(
                "Jane Doe",
                "thib@example.com",
                "0987654321",
                "SecureP@ssword123",
                null
        );

        RegisterResponse res = new RegisterResponse(
                UUID.randomUUID().toString(),
                "thib@example.com",
                "BUYER"
        );

        when(authService.register(any(RegisterRequest.class))).thenReturn(res);

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Verification OTP code has been sent to your email. Please verify within 10 minutes."))
                .andExpect(jsonPath("$.data.email").value("thib@example.com"))
                .andExpect(jsonPath("$.data.role").value("BUYER"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register/verify (Step 2) successfully returns HTTP 201 Created and official RegisterResponse")
    void verifyRegistration_Success() throws Exception {
        VerifyRegistrationRequest req = new VerifyRegistrationRequest("thib@example.com", "654321");
        String userId = UUID.randomUUID().toString();
        RegisterResponse res = new RegisterResponse(userId, "thib@example.com", "BUYER");

        when(authService.verifyRegistration(any(VerifyRegistrationRequest.class))).thenReturn(res);

        mockMvc.perform(post("/api/v1/auth/register/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Registration verified and account created successfully"))
                .andExpect(jsonPath("$.data.userId").value(userId))
                .andExpect(jsonPath("$.data.email").value("thib@example.com"))
                .andExpect(jsonPath("$.data.role").value("BUYER"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register/verify with invalid OTP returns HTTP 400 and USR_REGISTRATION_OTP_INVALID")
    void verifyRegistration_InvalidOtp_ReturnsBadRequest() throws Exception {
        VerifyRegistrationRequest req = new VerifyRegistrationRequest("thib@example.com", "000000");

        when(authService.verifyRegistration(any(VerifyRegistrationRequest.class)))
                .thenThrow(new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_INVALID));

        mockMvc.perform(post("/api/v1/auth/register/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_REGISTRATION_OTP_INVALID"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register/resend-otp successfully returns HTTP 200")
    void resendRegistrationOtp_Success() throws Exception {
        ResendRegistrationOtpRequest req = new ResendRegistrationOtpRequest("thib@example.com");

        mockMvc.perform(post("/api/v1/auth/register/resend-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("A new 6-digit verification code has been sent to your email"));

        org.mockito.Mockito.verify(authService).resendRegistrationOtp(any(ResendRegistrationOtpRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register fails on invalid validation data and returns HTTP 400")
    void register_ValidationError_ReturnsBadRequest() throws Exception {
        // Email sai định dạng, phone sai regex, password quá ngắn
        RegisterRequest invalidReq = new RegisterRequest(
                "",
                "invalid-email",
                "123",
                "123",
                null
        );

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/login successfully returns HTTP 200 and tokens")
    void login_Success() throws Exception {
        LoginRequest req = new LoginRequest("user@example.com", "Password@123");
        TokenResponse res = new TokenResponse("mock.jwt.token", "mock-refresh-token", 3600);

        when(authService.login(any(LoginRequest.class))).thenReturn(res);

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("mock.jwt.token"))
                .andExpect(jsonPath("$.data.refreshToken").value("mock-refresh-token"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout successfully returns HTTP 200")
    void logout_Success() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header("X-Refresh-Token", "some-refresh-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("POST /api/v1/auth/refresh successfully returns HTTP 200")
    void refresh_Success() throws Exception {
        TokenResponse res = new TokenResponse("new.jwt.token", "new-refresh-token", 3600);
        when(authService.refresh("old-refresh-token")).thenReturn(res);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header("X-Refresh-Token", "old-refresh-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("new.jwt.token"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register with duplicate email returns HTTP 409 Conflict and USR_EMAIL_ALREADY_EXISTS")
    void register_DuplicateEmail_ReturnsConflict() throws Exception {
        RegisterRequest req = new RegisterRequest(
                "Jane Doe",
                "duplicate@example.com",
                "0987654321",
                "SecureP@ssword123",
                null
        );

        when(authService.register(any(RegisterRequest.class)))
                .thenThrow(new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS));

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_EMAIL_ALREADY_EXISTS"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/login with locked account returns HTTP 423 Locked and USR_ACCOUNT_LOCKED")
    void login_AccountLocked_ReturnsLocked() throws Exception {
        LoginRequest req = new LoginRequest("locked@example.com", "Password@123");

        when(authService.login(any(LoginRequest.class)))
                .thenThrow(new BusinessException(UserErrorCode.USR_ACCOUNT_LOCKED));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isLocked())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_ACCOUNT_LOCKED"));
    }

    @Test
    @DisplayName("GET /.well-known/jwks.json returns HTTP 200 and Public Key list")
    void getJwkSet_Success() throws Exception {
        mockMvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys").isArray())
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].kid").value("test-key-id"));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // FORGOT & RESET PASSWORD ENDPOINT TESTS – UC-US-14, USR-WF-15
    // ─────────────────────────────────────────────────────────────────────────
    @Test
    @DisplayName("POST /api/v1/auth/forgot-password successfully returns HTTP 200")
    void forgotPassword_Success() throws Exception {
        ForgotPasswordRequest req = new ForgotPasswordRequest("user@example.com");

        mockMvc.perform(post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Password reset code has been sent if the email exists"));

        org.mockito.Mockito.verify(authService).forgotPassword(any(ForgotPasswordRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/auth/forgot-password with invalid email returns HTTP 400")
    void forgotPassword_InvalidEmail_ReturnsBadRequest() throws Exception {
        ForgotPasswordRequest req = new ForgotPasswordRequest("invalid-email-format");

        mockMvc.perform(post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/reset-password successfully returns HTTP 200")
    void resetPassword_Success() throws Exception {
        ResetPasswordRequest req = new ResetPasswordRequest("user@example.com", "123456", "NewPassword123@");

        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Password has been reset successfully"));

        org.mockito.Mockito.verify(authService).resetPassword(any(ResetPasswordRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/auth/reset-password with invalid OTP format (not 6 digits) returns HTTP 400")
    void resetPassword_InvalidCodeFormat_ReturnsBadRequest() throws Exception {
        ResetPasswordRequest req = new ResetPasswordRequest("user@example.com", "1234", "NewPassword123@");

        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/reset-password with expired OTP returns HTTP 400 and USR_RESET_CODE_EXPIRED")
    void resetPassword_ExpiredCode_ReturnsBadRequest() throws Exception {
        ResetPasswordRequest req = new ResetPasswordRequest("user@example.com", "123456", "NewPassword123@");

        org.mockito.Mockito.doThrow(new BusinessException(UserErrorCode.USR_RESET_CODE_EXPIRED))
                .when(authService).resetPassword(any(ResetPasswordRequest.class));

        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_RESET_CODE_EXPIRED"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/social-login successfully returns HTTP 200 with Access and Refresh tokens")
    void socialLogin_Success() throws Exception {
        SocialLoginRequest req = new SocialLoginRequest(com.nexus.user.domain.model.AuthProvider.GOOGLE, "valid-token");
        TokenResponse tokenResponse = new TokenResponse("access-token-123", "refresh-token-456", 3600L);

        when(authService.socialLogin(any(SocialLoginRequest.class))).thenReturn(tokenResponse);

        mockMvc.perform(post("/api/v1/auth/social-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("access-token-123"))
                .andExpect(jsonPath("$.data.refreshToken").value("refresh-token-456"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/social-login missing token returns HTTP 400 Validation")
    void socialLogin_BlankToken_ReturnsBadRequest() throws Exception {
        SocialLoginRequest req = new SocialLoginRequest(com.nexus.user.domain.model.AuthProvider.GOOGLE, "");

        mockMvc.perform(post("/api/v1/auth/social-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/social-login with invalid token returns HTTP 401 USR_INVALID_OAUTH2_TOKEN")
    void socialLogin_InvalidToken_ReturnsUnauthorized() throws Exception {
        SocialLoginRequest req = new SocialLoginRequest(com.nexus.user.domain.model.AuthProvider.GOOGLE, "bad-token");

        when(authService.socialLogin(any(SocialLoginRequest.class)))
                .thenThrow(new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN));

        mockMvc.perform(post("/api/v1/auth/social-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_OAUTH2_TOKEN"));
    }
}
