package com.nexus.user.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserSocialAccount;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtIssuer jwtIssuer;
    @Mock private DomainEventPublisher eventPublisher;
    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;
    @Mock private com.nexus.user.application.port.UserSocialAccountRepository userSocialAccountRepository;
    @Mock private com.nexus.user.infrastructure.security.oauth2.OAuth2VerifierFactory verifierFactory;
    @Mock private com.nexus.user.application.port.OAuth2UserVerifier googleVerifier;

    private AuthServiceImpl authService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        authService = new AuthServiceImpl(
                userRepository,
                passwordEncoder,
                jwtIssuer,
                eventPublisher,
                redisTemplate,
                userSocialAccountRepository,
                verifierFactory
        );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 1. REGISTER & OTP VERIFICATION FLOW TESTS (2-STEP REGISTRATION)
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Register & OTP Verification Flow Tests")
    class RegisterTests {

        private RegisterRequest validRequest;

        @BeforeEach
        void init() {
            validRequest = new RegisterRequest(
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "Password@123",
                    null
            );
        }

        @Test
        @DisplayName("Step 1 - Register success: encode password, cache in Redis (10m TTL), do NOT save to DB yet, and publish OTP Outbox event")
        void register_Success_CachesPendingAndPublishesOtpEvent() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(false);
            when(userRepository.existsByPhone("0901234567")).thenReturn(false);
            when(passwordEncoder.encode("Password@123")).thenReturn("hashedPassword123");
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);

            RegisterResponse response = authService.register(validRequest);

            assertNotNull(response);
            assertNotNull(response.userId());
            assertEquals("vana@example.com", response.email());
            assertEquals("BUYER", response.role());

            // Chưa lưu xuống bảng users khi chưa xác thực OTP
            verify(userRepository, never()).save(any());

            // Lưu thông tin tạm vào Redis kèm TTL 10 phút và Cooldown 60 giây
            verify(valueOperations).set(
                    eq("reg:pending:vana@example.com"),
                    anyString(),
                    eq(Duration.ofMinutes(10))
            );
            verify(redisTemplate).delete("reg:attempts:vana@example.com");
            verify(valueOperations).set(
                    eq("reg:cooldown:vana@example.com"),
                    eq("1"),
                    eq(Duration.ofSeconds(60))
            );

            // Verify Outbox Event gửi mã OTP đã được bắn
            verify(eventPublisher, times(1)).publish(
                    eq("USER"),
                    eq(response.userId()),
                    eq("user.registration-otp-requested.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("Step 1 - Register fails when email already exists: throws USR_EMAIL_ALREADY_EXISTS")
        void register_DuplicateEmail_ThrowsConflict() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.register(validRequest));

            assertEquals(UserErrorCode.USR_EMAIL_ALREADY_EXISTS.code(), ex.getErrorCode().code());
            verify(userRepository, never()).save(any());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }

        @Test
        @DisplayName("Step 1 - Register fails when phone already exists: throws USR_PHONE_ALREADY_EXISTS")
        void register_DuplicatePhone_ThrowsConflict() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(false);
            when(userRepository.existsByPhone("0901234567")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.register(validRequest));

            assertEquals(UserErrorCode.USR_PHONE_ALREADY_EXISTS.code(), ex.getErrorCode().code());
            verify(userRepository, never()).save(any());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }

        @Test
        @DisplayName("Step 2 - Verify OTP success: officially saves user to DB, deletes Redis keys, and publishes Welcome event (user.registered.v1)")
        void verifyRegistration_Success() throws Exception {
            UUID pendingId = UUID.randomUUID();
            AuthServiceImpl.PendingRegistration pending = new AuthServiceImpl.PendingRegistration(
                    pendingId,
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "hashedPassword123",
                    "BUYER",
                    "654321"
            );
            String pendingJson = objectMapper.writeValueAsString(pending);

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(pendingJson);
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(false);
            when(userRepository.existsByPhone("0901234567")).thenReturn(false);

            UUID officialUserId = UUID.randomUUID();
            User savedUser = User.builder()
                    .id(officialUserId)
                    .fullName("John Doe")
                    .email("vana@example.com")
                    .phone("0901234567")
                    .passwordHash("hashedPassword123")
                    .role("BUYER")
                    .status("ACTIVE")
                    .active(true)
                    .createdAt(Instant.now())
                    .updatedAt(Instant.now())
                    .build();

            when(userRepository.save(any(User.class))).thenReturn(savedUser);

            VerifyRegistrationRequest verifyReq = new VerifyRegistrationRequest("vana@example.com", "654321");
            RegisterResponse response = authService.verifyRegistration(verifyReq);

            assertNotNull(response);
            assertEquals(officialUserId.toString(), response.userId());
            assertEquals("vana@example.com", response.email());
            assertEquals("BUYER", response.role());

            verify(userRepository).save(argThat(u ->
                    u.getEmail().equals("vana@example.com") &&
                    u.getFullName().equals("John Doe") &&
                    u.getPasswordHash().equals("hashedPassword123") &&
                    u.getRole().equals("BUYER")
            ));

            // Xóa dữ liệu tạm trên Redis
            verify(redisTemplate).delete("reg:pending:vana@example.com");
            verify(redisTemplate).delete("reg:attempts:vana@example.com");
            verify(redisTemplate).delete("reg:cooldown:vana@example.com");

            // Phát sự kiện user.registered.v1 để gửi mail Welcome
            verify(eventPublisher).publish(
                    eq("USER"),
                    eq(officialUserId.toString()),
                    eq("user.registered.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("Step 2 - Verify OTP fails when pending registration expired: throws USR_REGISTRATION_OTP_EXPIRED")
        void verifyRegistration_Expired_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(null);

            VerifyRegistrationRequest verifyReq = new VerifyRegistrationRequest("vana@example.com", "654321");

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.verifyRegistration(verifyReq));

            assertEquals(UserErrorCode.USR_REGISTRATION_OTP_EXPIRED, ex.getErrorCode());
            verify(userRepository, never()).save(any());
        }

        @Test
        @DisplayName("Step 2 - Verify OTP fails on wrong code (attempt < 5): increments counter and throws USR_REGISTRATION_OTP_INVALID")
        void verifyRegistration_InvalidCode_IncrementsAttempts() throws Exception {
            AuthServiceImpl.PendingRegistration pending = new AuthServiceImpl.PendingRegistration(
                    UUID.randomUUID(),
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "hashedPassword123",
                    "BUYER",
                    "654321"
            );
            String pendingJson = objectMapper.writeValueAsString(pending);

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(pendingJson);
            when(valueOperations.increment("reg:attempts:vana@example.com")).thenReturn(1L);

            VerifyRegistrationRequest verifyReq = new VerifyRegistrationRequest("vana@example.com", "000000");

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.verifyRegistration(verifyReq));

            assertEquals(UserErrorCode.USR_REGISTRATION_OTP_INVALID, ex.getErrorCode());
            verify(valueOperations).increment("reg:attempts:vana@example.com");
            verify(userRepository, never()).save(any());
        }

        @Test
        @DisplayName("Step 2 - Verify OTP fails on 5th wrong attempt: deletes pending session and throws USR_REGISTRATION_OTP_MAX_ATTEMPTS")
        void verifyRegistration_MaxAttempts_DeletesSessionAndThrowsException() throws Exception {
            AuthServiceImpl.PendingRegistration pending = new AuthServiceImpl.PendingRegistration(
                    UUID.randomUUID(),
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "hashedPassword123",
                    "BUYER",
                    "654321"
            );
            String pendingJson = objectMapper.writeValueAsString(pending);

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(pendingJson);
            when(valueOperations.increment("reg:attempts:vana@example.com")).thenReturn(5L);

            VerifyRegistrationRequest verifyReq = new VerifyRegistrationRequest("vana@example.com", "000000");

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.verifyRegistration(verifyReq));

            assertEquals(UserErrorCode.USR_REGISTRATION_OTP_MAX_ATTEMPTS, ex.getErrorCode());
            verify(redisTemplate).delete("reg:pending:vana@example.com");
            verify(redisTemplate).delete("reg:attempts:vana@example.com");
            verify(redisTemplate).delete("reg:cooldown:vana@example.com");
            verify(userRepository, never()).save(any());
        }

        @Test
        @DisplayName("Resend OTP success: updates OTP in Redis, resets attempts, sets cooldown, and publishes event")
        void resendRegistrationOtp_Success() throws Exception {
            UUID pendingId = UUID.randomUUID();
            AuthServiceImpl.PendingRegistration pending = new AuthServiceImpl.PendingRegistration(
                    pendingId,
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "hashedPassword123",
                    "BUYER",
                    "654321"
            );
            String pendingJson = objectMapper.writeValueAsString(pending);

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(pendingJson);
            when(redisTemplate.hasKey("reg:cooldown:vana@example.com")).thenReturn(false);

            authService.resendRegistrationOtp(new ResendRegistrationOtpRequest("vana@example.com"));

            verify(valueOperations).set(
                    eq("reg:pending:vana@example.com"),
                    anyString(),
                    eq(Duration.ofMinutes(10))
            );
            verify(redisTemplate).delete("reg:attempts:vana@example.com");
            verify(valueOperations).set(
                    eq("reg:cooldown:vana@example.com"),
                    eq("1"),
                    eq(Duration.ofSeconds(60))
            );
            verify(eventPublisher).publish(
                    eq("USER"),
                    eq(pendingId.toString()),
                    eq("user.registration-otp-requested.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("Resend OTP fails within 60s cooldown: throws USR_REGISTRATION_OTP_COOLDOWN")
        void resendRegistrationOtp_CooldownActive_ThrowsException() throws Exception {
            AuthServiceImpl.PendingRegistration pending = new AuthServiceImpl.PendingRegistration(
                    UUID.randomUUID(),
                    "John Doe",
                    "vana@example.com",
                    "0901234567",
                    "hashedPassword123",
                    "BUYER",
                    "654321"
            );
            String pendingJson = objectMapper.writeValueAsString(pending);

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("reg:pending:vana@example.com")).thenReturn(pendingJson);
            when(redisTemplate.hasKey("reg:cooldown:vana@example.com")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.resendRegistrationOtp(new ResendRegistrationOtpRequest("vana@example.com")));

            assertEquals(UserErrorCode.USR_REGISTRATION_OTP_COOLDOWN, ex.getErrorCode());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 2. LOGIN FLOW & BRUTE-FORCE TESTS
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Login Flow & Brute-Force Tests")
    class LoginTests {

        private User activeUser;

        @BeforeEach
        void init() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            activeUser = User.builder()
                    .id(UUID.randomUUID())
                    .fullName("John Doe")
                    .email("user@example.com")
                    .phone("0901234567")
                    .passwordHash("hashedPassword123")
                    .role("BUYER")
                    .active(true)
                    .createdAt(Instant.now())
                    .updatedAt(Instant.now())
                    .build();
        }

        @Test
        @DisplayName("Login success with email: returns token and clears redis attempts")
        void login_Success_WithEmail() {
            LoginRequest req = new LoginRequest("user@example.com", "Password@123");
            TokenResponse tokenResponse = new TokenResponse("access.token.jwt", "refresh-token-uuid", 3600);

            when(valueOperations.get("login:fail:user@example.com")).thenReturn(null);
            when(userRepository.findByEmailOrPhone("user@example.com")).thenReturn(Optional.of(activeUser));
            when(passwordEncoder.matches("Password@123", "hashedPassword123")).thenReturn(true);
            when(jwtIssuer.issue(activeUser)).thenReturn(tokenResponse);

            TokenResponse res = authService.login(req);

            assertNotNull(res);
            assertEquals("access.token.jwt", res.accessToken());
            assertEquals("refresh-token-uuid", res.refreshToken());
            assertEquals(3600, res.expiresIn());
            verify(redisTemplate).delete("login:fail:user@example.com");
        }

        @Test
        @DisplayName("Login success with phone number")
        void login_Success_WithPhone() {
            LoginRequest req = new LoginRequest("0901234567", "Password@123");
            TokenResponse tokenResponse = new TokenResponse("access.token.jwt", "refresh-token-uuid", 3600);

            when(valueOperations.get("login:fail:0901234567")).thenReturn(null);
            when(userRepository.findByEmailOrPhone("0901234567")).thenReturn(Optional.of(activeUser));
            when(passwordEncoder.matches("Password@123", "hashedPassword123")).thenReturn(true);
            when(jwtIssuer.issue(activeUser)).thenReturn(tokenResponse);

            TokenResponse res = authService.login(req);

            assertNotNull(res);
            assertEquals("access.token.jwt", res.accessToken());
            verify(redisTemplate).delete("login:fail:0901234567");
        }

        @Test
        @DisplayName("Login fails due to wrong password (attempts 1-4): increments failure counter in Redis")
        void login_WrongPassword_IncrementsAttempts() {
            LoginRequest req = new LoginRequest("user@example.com", "WrongPassword");
            when(valueOperations.get("login:fail:user@example.com")).thenReturn("1");
            when(userRepository.findByEmailOrPhone("user@example.com")).thenReturn(Optional.of(activeUser));
            when(passwordEncoder.matches("WrongPassword", "hashedPassword123")).thenReturn(false);
            when(valueOperations.increment("login:fail:user@example.com")).thenReturn(2L);

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_INVALID_CREDENTIALS.code(), ex.getErrorCode().code());
            verify(valueOperations).increment("login:fail:user@example.com");
        }

        @Test
        @DisplayName("Login fails on 5th wrong password attempt: locks account immediately and throws USR_ACCOUNT_LOCKED (HTTP 423)")
        void login_FifthWrongPassword_ImmediatelyLocksAccount() {
            LoginRequest req = new LoginRequest("user@example.com", "WrongPassword");
            when(valueOperations.get("login:fail:user@example.com")).thenReturn("4");
            when(userRepository.findByEmailOrPhone("user@example.com")).thenReturn(Optional.of(activeUser));
            when(passwordEncoder.matches("WrongPassword", "hashedPassword123")).thenReturn(false);
            when(valueOperations.increment("login:fail:user@example.com")).thenReturn(5L);

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_ACCOUNT_LOCKED.code(), ex.getErrorCode().code());
            verify(valueOperations).increment("login:fail:user@example.com");
        }

        @Test
        @DisplayName("Login blocked when attempts reach 5: throws USR_ACCOUNT_LOCKED (HTTP 423)")
        void login_ExceedAttempts_LocksAccount() {
            LoginRequest req = new LoginRequest("user@example.com", "Password@123");
            when(valueOperations.get("login:fail:user@example.com")).thenReturn("5");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_ACCOUNT_LOCKED.code(), ex.getErrorCode().code());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("Inactive account: throws USR_ACCOUNT_INACTIVE (HTTP 403)")
        void login_InactiveAccount_ThrowsForbidden() {
            User inactiveUser = User.builder()
                    .id(UUID.randomUUID())
                    .fullName("Locked User")
                    .email("inactive@example.com")
                    .phone("0900000000")
                    .passwordHash("hash")
                    .role("BUYER")
                    .active(false)
                    .build();

            LoginRequest req = new LoginRequest("inactive@example.com", "Password@123");
            when(valueOperations.get("login:fail:inactive@example.com")).thenReturn(null);
            when(userRepository.findByEmailOrPhone("inactive@example.com")).thenReturn(Optional.of(inactiveUser));
            when(passwordEncoder.matches("Password@123", "hash")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_ACCOUNT_INACTIVE.code(), ex.getErrorCode().code());
        }

        @Test
        @DisplayName("Tài khoản OAuth2 không có mật khẩu (passwordHash = null): ném USR_INVALID_CREDENTIALS")
        void login_PasswordlessUser_ThrowsInvalidCredentials() {
            User socialUser = User.builder()
                    .id(UUID.randomUUID())
                    .fullName("Google User")
                    .email("google@example.com")
                    .passwordHash(null)
                    .role("BUYER")
                    .active(true)
                    .build();

            LoginRequest req = new LoginRequest("google@example.com", "Password@123");
            when(valueOperations.get("login:fail:google@example.com")).thenReturn(null);
            when(userRepository.findByEmailOrPhone("google@example.com")).thenReturn(Optional.of(socialUser));
            when(valueOperations.increment("login:fail:google@example.com")).thenReturn(1L);

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_INVALID_CREDENTIALS.code(), ex.getErrorCode().code());
            verify(passwordEncoder, never()).matches(any(), any());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 3. LOGOUT & REFRESH TOKEN TESTS
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Logout & Refresh Token Tests")
    class LogoutAndRefreshTests {

        @Test
        @DisplayName("Logout success: invokes jwtIssuer.revoke()")
        void logout_Success() {
            authService.logout("valid-refresh-token");
            verify(jwtIssuer).revoke("valid-refresh-token");
        }

        @Test
        @DisplayName("Refresh success: invokes jwtIssuer.refresh() returning new token pair")
        void refresh_Success() {
            TokenResponse tokenResponse = new TokenResponse("new.access.token", "new-refresh-token", 3600);
            when(jwtIssuer.refresh("valid-refresh-token")).thenReturn(tokenResponse);

            TokenResponse res = authService.refresh("valid-refresh-token");

            assertNotNull(res);
            assertEquals("new.access.token", res.accessToken());
            assertEquals("new-refresh-token", res.refreshToken());
            verify(jwtIssuer).refresh("valid-refresh-token");
        }

        @Test
        @DisplayName("Refresh fails when JwtIssuer throws USR_INVALID_REFRESH_TOKEN")
        void refresh_InvalidToken_ThrowsUnauthorized() {
            when(jwtIssuer.refresh("expired-token"))
                    .thenThrow(new BusinessException(UserErrorCode.USR_INVALID_REFRESH_TOKEN));

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.refresh("expired-token"));

            assertEquals(UserErrorCode.USR_INVALID_REFRESH_TOKEN.code(), ex.getErrorCode().code());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 4. FORGOT PASSWORD FLOW TESTS – UC-US-14, USR-WF-15
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Forgot Password Tests")
    class ForgotPasswordTests {

        @Test
        @DisplayName("User exists: generates 6-digit OTP, saves to Redis with 15min TTL, publishes Outbox event")
        void forgotPassword_UserExists_Success() {
            User user = User.builder()
                    .id(UUID.randomUUID())
                    .email("test@nexus.com")
                    .role("BUYER")
                    .active(true)
                    .build();

            when(userRepository.findByEmailOrPhone("test@nexus.com")).thenReturn(Optional.of(user));
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);

            authService.forgotPassword(new ForgotPasswordRequest("Test@Nexus.com"));

            verify(valueOperations).set(
                    eq("pwd:reset:test@nexus.com"),
                    matches("^[0-9]{6}$"),
                    eq(Duration.ofMinutes(15))
            );
            verify(eventPublisher).publish(
                    eq("USER"),
                    eq(user.getId().toString()),
                    eq("user.password-reset-requested.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("User does not exist: silent return, does not save to Redis, does not publish event (anti-enumeration)")
        void forgotPassword_UserNotFound_SilentReturn() {
            when(userRepository.findByEmailOrPhone("unknown@nexus.com")).thenReturn(Optional.empty());

            assertDoesNotThrow(() -> authService.forgotPassword(new ForgotPasswordRequest("unknown@nexus.com")));

            verify(redisTemplate, never()).opsForValue();
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 5. RESET PASSWORD FLOW TESTS – UC-US-14, USR-WF-15
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Reset Password Tests")
    class ResetPasswordTests {

        @Test
        @DisplayName("OTP expired or not found in Redis -> USR_RESET_CODE_EXPIRED")
        void resetPassword_CodeExpired_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn(null);

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_RESET_CODE_EXPIRED, ex.getErrorCode());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("OTP does not match -> USR_RESET_CODE_INVALID")
        void resetPassword_CodeInvalid_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("999999");

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_RESET_CODE_INVALID, ex.getErrorCode());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("User does not exist -> USR_USER_NOT_FOUND")
        void resetPassword_UserNotFound_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("123456");
            when(userRepository.findByEmailOrPhone("test@nexus.com")).thenReturn(Optional.empty());

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
        }

        @Test
        @DisplayName("New password same as old password -> USR_PASSWORD_SAME_AS_OLD")
        void resetPassword_SameAsOldPassword_ThrowsException() {
            User user = User.builder()
                    .id(UUID.randomUUID())
                    .email("test@nexus.com")
                    .passwordHash("$2a$10$oldHashValue")
                    .active(true)
                    .build();

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("123456");
            when(userRepository.findByEmailOrPhone("test@nexus.com")).thenReturn(Optional.of(user));
            when(passwordEncoder.matches("OldPassword123@", "$2a$10$oldHashValue")).thenReturn(true);

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "OldPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_PASSWORD_SAME_AS_OLD, ex.getErrorCode());
            verify(userRepository, never()).save(any());
        }

        @Test
        @DisplayName("Reset password success: updates DB, clears Redis, publishes Outbox event")
        void resetPassword_Success() {
            User user = User.builder()
                    .id(UUID.randomUUID())
                    .email("test@nexus.com")
                    .passwordHash("$2a$10$oldHashValue")
                    .active(true)
                    .build();

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("123456");
            when(userRepository.findByEmailOrPhone("test@nexus.com")).thenReturn(Optional.of(user));
            when(passwordEncoder.matches("NewPassword123@", "$2a$10$oldHashValue")).thenReturn(false);
            when(passwordEncoder.encode("NewPassword123@")).thenReturn("$2a$10$newHashValue");

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            authService.resetPassword(request);

            assertEquals("$2a$10$newHashValue", user.getPasswordHash());
            verify(userRepository).save(user);
            verify(redisTemplate).delete("pwd:reset:test@nexus.com");
            verify(eventPublisher).publish(
                    eq("USER"),
                    eq(user.getId().toString()),
                    eq("user.password-reset.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("Đặt lại mật khẩu cho tài khoản OAuth2 (passwordHash = null): thành công cập nhật mật khẩu lần đầu")
        void resetPassword_PasswordlessUser_Success() {
            User socialUser = User.builder()
                    .id(UUID.randomUUID())
                    .email("google@nexus.com")
                    .passwordHash(null)
                    .active(true)
                    .build();

            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:google@nexus.com")).thenReturn("123456");
            when(userRepository.findByEmailOrPhone("google@nexus.com")).thenReturn(Optional.of(socialUser));
            when(passwordEncoder.encode("NewPassword123@")).thenReturn("$2a$10$encodedNewPass");

            ResetPasswordRequest request = new ResetPasswordRequest("google@nexus.com", "123456", "NewPassword123@");

            authService.resetPassword(request);

            assertEquals("$2a$10$encodedNewPass", socialUser.getPasswordHash());
            verify(userRepository).save(socialUser);
            verify(passwordEncoder, never()).matches(any(), any());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 6. SOCIAL LOGIN TESTS (OAuth2 - Google)
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Social Login Tests")
    class SocialLoginTests {

        private final String validToken = "valid-google-id-token";
        private final OAuth2UserInfo userInfo = new OAuth2UserInfo(
                AuthProvider.GOOGLE,
                "google-sub-12345",
                "googleuser@nexus.com",
                "Google User",
                "https://avatar.google.com/pic.jpg",
                true
        );
        private final TokenResponse expectedTokenResponse = new TokenResponse("access-token", "refresh-token", 3600L);

        @Test
        @DisplayName("Social login success with previously linked account")
        void socialLogin_ExistingLinkedAccount_Success() {
            SocialLoginRequest request = new SocialLoginRequest(AuthProvider.GOOGLE, validToken);
            UUID userId = UUID.randomUUID();
            User user = User.builder()
                    .id(userId)
                    .email("googleuser@nexus.com")
                    .fullName("Google User")
                    .active(true)
                    .status("ACTIVE")
                    .build();

            UserSocialAccount existingSocial = UserSocialAccount.builder()
                    .userId(userId)
                    .provider("GOOGLE")
                    .providerUserId("google-sub-12345")
                    .email("googleuser@nexus.com")
                    .build();

            when(verifierFactory.getVerifier(AuthProvider.GOOGLE)).thenReturn(googleVerifier);
            when(googleVerifier.verify(validToken)).thenReturn(userInfo);
            when(userSocialAccountRepository.findByProviderAndProviderUserId("GOOGLE", "google-sub-12345"))
                    .thenReturn(Optional.of(existingSocial));
            when(userRepository.findById(userId)).thenReturn(Optional.of(user));
            when(jwtIssuer.issue(user)).thenReturn(expectedTokenResponse);

            TokenResponse response = authService.socialLogin(request);

            assertNotNull(response);
            assertEquals("access-token", response.accessToken());
            verify(userRepository, never()).save(any());
            verify(userSocialAccountRepository, never()).save(any());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }

        @Test
        @DisplayName("First-time social login with existing email -> Automatically links account")
        void socialLogin_ExistingEmail_LinksAccountSuccessfully() {
            SocialLoginRequest request = new SocialLoginRequest(AuthProvider.GOOGLE, validToken);
            UUID userId = UUID.randomUUID();
            User user = User.builder()
                    .id(userId)
                    .email("googleuser@nexus.com")
                    .fullName("Existing User")
                    .active(true)
                    .status("ACTIVE")
                    .build();

            when(verifierFactory.getVerifier(AuthProvider.GOOGLE)).thenReturn(googleVerifier);
            when(googleVerifier.verify(validToken)).thenReturn(userInfo);
            when(userSocialAccountRepository.findByProviderAndProviderUserId("GOOGLE", "google-sub-12345"))
                    .thenReturn(Optional.empty());
            when(userRepository.findByEmail("googleuser@nexus.com")).thenReturn(Optional.of(user));
            when(jwtIssuer.issue(user)).thenReturn(expectedTokenResponse);

            TokenResponse response = authService.socialLogin(request);

            assertNotNull(response);
            assertEquals("access-token", response.accessToken());
            verify(userSocialAccountRepository).save(argThat(social ->
                    social.getUserId().equals(userId) &&
                    social.getProvider().equals("GOOGLE") &&
                    social.getProviderUserId().equals("google-sub-12345")
            ));
            verify(userRepository, never()).save(any());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }

        @Test
        @DisplayName("First-time social login with brand new user -> Auto-registers and publishes Outbox event")
        void socialLogin_NewUser_AutoRegistersAndIssuesTokens() {
            SocialLoginRequest request = new SocialLoginRequest(AuthProvider.GOOGLE, validToken);
            UUID newUserId = UUID.randomUUID();
            User savedUser = User.builder()
                    .id(newUserId)
                    .email("googleuser@nexus.com")
                    .fullName("Google User")
                    .role("BUYER")
                    .active(true)
                    .status("ACTIVE")
                    .build();

            when(verifierFactory.getVerifier(AuthProvider.GOOGLE)).thenReturn(googleVerifier);
            when(googleVerifier.verify(validToken)).thenReturn(userInfo);
            when(userSocialAccountRepository.findByProviderAndProviderUserId("GOOGLE", "google-sub-12345"))
                    .thenReturn(Optional.empty());
            when(userRepository.findByEmail("googleuser@nexus.com")).thenReturn(Optional.empty());
            when(userRepository.save(any(User.class))).thenReturn(savedUser);
            when(jwtIssuer.issue(savedUser)).thenReturn(expectedTokenResponse);

            TokenResponse response = authService.socialLogin(request);

            assertNotNull(response);
            assertEquals("access-token", response.accessToken());
            verify(userRepository).save(argThat(u ->
                    u.getEmail().equals("googleuser@nexus.com") &&
                    u.getFullName().equals("Google User") &&
                    u.getRole().equals("BUYER")
            ));
            verify(userSocialAccountRepository).save(argThat(social ->
                    social.getUserId().equals(newUserId) &&
                    social.getProvider().equals("GOOGLE") &&
                    social.getProviderUserId().equals("google-sub-12345")
            ));
            verify(eventPublisher).publish(eq("USER"), eq(newUserId.toString()), eq("user.registered.v1"), any());
        }

        @Test
        @DisplayName("Linked account is locked/inactive -> Throws BusinessException USR_ACCOUNT_INACTIVE")
        void socialLogin_InactiveUser_ThrowsException() {
            SocialLoginRequest request = new SocialLoginRequest(AuthProvider.GOOGLE, validToken);
            UUID userId = UUID.randomUUID();
            User blockedUser = User.builder()
                    .id(userId)
                    .email("googleuser@nexus.com")
                    .fullName("Blocked User")
                    .active(false)
                    .status("BLOCKED")
                    .build();

            UserSocialAccount existingSocial = UserSocialAccount.builder()
                    .userId(userId)
                    .provider("GOOGLE")
                    .providerUserId("google-sub-12345")
                    .email("googleuser@nexus.com")
                    .build();

            when(verifierFactory.getVerifier(AuthProvider.GOOGLE)).thenReturn(googleVerifier);
            when(googleVerifier.verify(validToken)).thenReturn(userInfo);
            when(userSocialAccountRepository.findByProviderAndProviderUserId("GOOGLE", "google-sub-12345"))
                    .thenReturn(Optional.of(existingSocial));
            when(userRepository.findById(userId)).thenReturn(Optional.of(blockedUser));

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.socialLogin(request));
            assertEquals(UserErrorCode.USR_ACCOUNT_INACTIVE, ex.getErrorCode());
            verify(jwtIssuer, never()).issue(any());
        }

        @Test
        @DisplayName("Invalid third-party token -> Throws INVALID_OAUTH2_TOKEN")
        void socialLogin_InvalidToken_ThrowsException() {
            SocialLoginRequest request = new SocialLoginRequest(AuthProvider.GOOGLE, "invalid-token");

            when(verifierFactory.getVerifier(AuthProvider.GOOGLE)).thenReturn(googleVerifier);
            when(googleVerifier.verify("invalid-token")).thenThrow(new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN));

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.socialLogin(request));
            assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, ex.getErrorCode());
            verify(userSocialAccountRepository, never()).findByProviderAndProviderUserId(any(), any());
        }
    }
}
