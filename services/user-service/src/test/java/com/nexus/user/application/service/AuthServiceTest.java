package com.nexus.user.application.service;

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
    // 1. REGISTER FLOW TESTS
    // ─────────────────────────────────────────────────────────────────────────
    @Nested
    @DisplayName("Register Flow Tests")
    class RegisterTests {

        private RegisterRequest validRequest;

        @BeforeEach
        void init() {
            validRequest = new RegisterRequest(
                    "Nguyễn Văn A",
                    "vana@example.com",
                    "0901234567",
                    "Password@123",
                    null
            );
        }

        @Test
        @DisplayName("Đăng ký thành công: mã hóa mật khẩu, gán BUYER, lưu DB và bắn Outbox event")
        void register_Success() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(false);
            when(userRepository.existsByPhone("0901234567")).thenReturn(false);
            when(passwordEncoder.encode("Password@123")).thenReturn("hashedPassword123");

            UUID userId = UUID.randomUUID();
            User savedUser = User.builder()
                    .id(userId)
                    .fullName("Nguyễn Văn A")
                    .email("vana@example.com")
                    .phone("0901234567")
                    .passwordHash("hashedPassword123")
                    .role("BUYER")
                    .active(true)
                    .createdAt(Instant.now())
                    .updatedAt(Instant.now())
                    .build();

            when(userRepository.save(any(User.class))).thenReturn(savedUser);

            RegisterResponse response = authService.register(validRequest);

            assertNotNull(response);
            assertEquals(userId.toString(), response.userId());
            assertEquals("vana@example.com", response.email());
            assertEquals("BUYER", response.role());

            // Verify Outbox Event đã được bắn đúng convention
            verify(eventPublisher, times(1)).publish(
                    eq("USER"),
                    eq(userId.toString()),
                    eq("user.registered.v1"),
                    any()
            );
        }

        @Test
        @DisplayName("Đăng ký thất bại khi email đã tồn tại: ném lỗi USR_EMAIL_ALREADY_EXISTS")
        void register_DuplicateEmail_ThrowsConflict() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.register(validRequest));

            assertEquals(UserErrorCode.USR_EMAIL_ALREADY_EXISTS.code(), ex.getErrorCode().code());
            verify(userRepository, never()).save(any());
            verify(eventPublisher, never()).publish(any(), any(), any(), any());
        }

        @Test
        @DisplayName("Đăng ký thất bại khi số điện thoại đã tồn tại: ném lỗi USR_PHONE_ALREADY_EXISTS")
        void register_DuplicatePhone_ThrowsConflict() {
            when(userRepository.existsByEmail("vana@example.com")).thenReturn(false);
            when(userRepository.existsByPhone("0901234567")).thenReturn(true);

            BusinessException ex = assertThrows(BusinessException.class,
                    () -> authService.register(validRequest));

            assertEquals(UserErrorCode.USR_PHONE_ALREADY_EXISTS.code(), ex.getErrorCode().code());
            verify(userRepository, never()).save(any());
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
                    .fullName("Nguyễn Văn A")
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
        @DisplayName("Đăng nhập thành công bằng email: trả về token và xóa redis attempts")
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
        @DisplayName("Đăng nhập thành công bằng số điện thoại")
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
        @DisplayName("Đăng nhập thất bại do sai mật khẩu (lần 1-4): tăng attempt đếm lỗi trên Redis")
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
        @DisplayName("Đăng nhập sai mật khẩu lần thứ 5: lập tức khóa tài khoản và ném USR_ACCOUNT_LOCKED (HTTP 423)")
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
        @DisplayName("Đăng nhập bị chặn khi sai quá 5 lần: ném USR_ACCOUNT_LOCKED (HTTP 423)")
        void login_ExceedAttempts_LocksAccount() {
            LoginRequest req = new LoginRequest("user@example.com", "Password@123");
            when(valueOperations.get("login:fail:user@example.com")).thenReturn("5");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));

            assertEquals(UserErrorCode.USR_ACCOUNT_LOCKED.code(), ex.getErrorCode().code());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("Tài khoản bị vô hiệu hóa: ném USR_ACCOUNT_INACTIVE (HTTP 403)")
        void login_InactiveAccount_ThrowsForbidden() {
            User inactiveUser = User.builder()
                    .id(UUID.randomUUID())
                    .fullName("Bị Khóa")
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
        @DisplayName("Logout thành công: gọi jwtIssuer.revoke()")
        void logout_Success() {
            authService.logout("valid-refresh-token");
            verify(jwtIssuer).revoke("valid-refresh-token");
        }

        @Test
        @DisplayName("Refresh thành công: gọi jwtIssuer.refresh() trả về cặp token mới")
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
        @DisplayName("Refresh thất bại khi JwtIssuer ném lỗi USR_INVALID_REFRESH_TOKEN")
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
        @DisplayName("User tồn tại: sinh mã OTP 6 số, lưu Redis TTL 15 phút, phát Outbox event")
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
        @DisplayName("User không tồn tại: kết thúc êm dịu, không lưu Redis, không phát event (chống enumeration)")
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
        @DisplayName("Mã OTP hết hạn hoặc không tồn tại trong Redis -> USR_RESET_CODE_EXPIRED")
        void resetPassword_CodeExpired_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn(null);

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_RESET_CODE_EXPIRED, ex.getErrorCode());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("Mã OTP không khớp -> USR_RESET_CODE_INVALID")
        void resetPassword_CodeInvalid_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("999999");

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_RESET_CODE_INVALID, ex.getErrorCode());
            verify(userRepository, never()).findByEmailOrPhone(any());
        }

        @Test
        @DisplayName("User không tồn tại -> USR_USER_NOT_FOUND")
        void resetPassword_UserNotFound_ThrowsException() {
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);
            when(valueOperations.get("pwd:reset:test@nexus.com")).thenReturn("123456");
            when(userRepository.findByEmailOrPhone("test@nexus.com")).thenReturn(Optional.empty());

            ResetPasswordRequest request = new ResetPasswordRequest("test@nexus.com", "123456", "NewPassword123@");

            BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
            assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
        }

        @Test
        @DisplayName("Mật khẩu mới trùng mật khẩu cũ -> USR_PASSWORD_SAME_AS_OLD")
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
        @DisplayName("Đặt lại mật khẩu thành công: cập nhật DB, xóa Redis, phát Outbox event")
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
    // 5. SOCIAL LOGIN TESTS (OAuth2 - Google)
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
        @DisplayName("Đăng nhập thành công với tài khoản mạng xã hội đã liên kết trước đó")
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
        @DisplayName("Đăng nhập mạng xã hội lần đầu nhưng email đã tồn tại -> Liên kết tài khoản tự động")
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
        @DisplayName("Đăng nhập mạng xã hội lần đầu với người dùng hoàn toàn mới -> Tự động đăng ký và phát Outbox event")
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
        @DisplayName("Tài khoản liên kết bị khóa/vô hiệu hóa -> Ném BusinessException USR_ACCOUNT_INACTIVE")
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
        @DisplayName("Token không hợp lệ từ bên thứ 3 -> Ném ngoại lệ INVALID_OAUTH2_TOKEN")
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
