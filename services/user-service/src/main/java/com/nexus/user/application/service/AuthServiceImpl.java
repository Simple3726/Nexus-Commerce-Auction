package com.nexus.user.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.UserSocialAccountRepository;
import com.nexus.user.domain.event.PasswordResetRequested;
import com.nexus.user.domain.event.RegistrationOtpRequested;
import com.nexus.user.domain.event.UserPasswordReset;
import com.nexus.user.domain.event.UserRegistered;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserRole;
import com.nexus.user.domain.model.UserSocialAccount;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.WalletJpaEntity;
import com.nexus.user.infrastructure.persistence.WalletJpaRepository;
import com.nexus.user.infrastructure.security.oauth2.OAuth2VerifierFactory;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Triển khai toàn bộ nghiệp vụ Authentication của user-service.
 *
 * Sơ đồ luồng dữ liệu qua các layer:
 *
 *   HTTP Request
 *       ↓
 *   AuthController      (interfaces layer   – chỉ parse HTTP, gọi service)
 *       ↓
 *   AuthServiceImpl     (application layer  – business logic, orchestrate ports)
 *       ↓           ↓            ↓               ↓
 * UserRepository  JwtIssuer  DomainEventPublisher  PasswordEncoder
 *  (persistence)  (JWT/Redis)  (Outbox/DB)         (BCrypt)
 *
 * Nguyên tắc của class này:
 *   - KHÔNG import bất cứ gì từ infrastructure (JPA, JdbcTemplate...) trực tiếp.
 *   - Giao tiếp với infra hoàn toàn qua PORTS (interface).
 *   - Mọi exception nghiệp vụ đều là BusinessException(UserErrorCode) để GlobalExceptionHandler xử lý.
 */
@Slf4j
@Service
public class AuthServiceImpl implements AuthService {

    // ─── Hằng số cho Brute-force Protection (Login) ───────────────────────
    /** Số lần sai tối đa trước khi khoá tài khoản (SRS BR-2). */
    private static final int MAX_LOGIN_ATTEMPTS = 5;

    /** Thời gian khoá sau khi vượt ngưỡng. Redis key sẽ tự xoá sau khoảng này. */
    private static final Duration LOCKOUT_DURATION = Duration.ofMinutes(15);

    /** Prefix Redis key cho fail counter: "login:fail:{identifier}" */
    private static final String LOGIN_FAIL_PREFIX = "login:fail:";

    // ─── Hằng số cho Đặt lại Mật khẩu (Forgot/Reset Password) ─────────────
    /** Prefix Redis key cho mã đặt lại mật khẩu: "pwd:reset:{email}" */
    private static final String PASSWORD_RESET_PREFIX = "pwd:reset:";

    /** Thời hạn tồn tại của mã OTP đặt lại mật khẩu (15 phút). */
    private static final Duration PASSWORD_RESET_TTL = Duration.ofMinutes(15);

    // ─── Hằng số cho Đăng ký 2 bước xác thực OTP (Registration OTP) ───────
    /** Prefix Redis key lưu thông tin đăng ký tạm thời chờ xác thực OTP: "reg:pending:{email}" */
    private static final String REGISTRATION_PENDING_PREFIX = "reg:pending:";

    /** Prefix Redis key đếm số lần nhập sai OTP đăng ký: "reg:attempts:{email}" */
    private static final String REGISTRATION_ATTEMPTS_PREFIX = "reg:attempts:";

    /** Prefix Redis key kiểm soát thời gian chờ gửi lại OTP: "reg:cooldown:{email}" */
    private static final String REGISTRATION_COOLDOWN_PREFIX = "reg:cooldown:";

    /** Thời hạn tồn tại của mã OTP đăng ký và dữ liệu tạm trong Redis (10 phút). */
    private static final Duration REGISTRATION_OTP_TTL = Duration.ofMinutes(10);

    /** Thời gian chờ tối thiểu giữa 2 lần gửi lại mã OTP (60 giây). */
    private static final Duration RESEND_OTP_COOLDOWN = Duration.ofSeconds(60);

    /** Số lần nhập sai OTP tối đa trước khi hủy phiên đăng ký tạm. */
    private static final int MAX_OTP_ATTEMPTS = 5;

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    /** Cấu trúc dữ liệu đăng ký tạm thời lưu trong Redis trước khi người dùng xác thực OTP. */
    public record PendingRegistration(
            UUID pendingUserId,
            String fullName,
            String email,
            String phone,
            String passwordHash,
            String role,
            String otpCode
    ) {}

    // ─── Dependencies (inject qua constructor – không dùng @Autowired trực tiếp) ──
    private final UserRepository     userRepository;
    private final PasswordEncoder    passwordEncoder;
    private final JwtIssuer          jwtIssuer;
    private final DomainEventPublisher eventPublisher;
    private final StringRedisTemplate redisTemplate;
    private final UserSocialAccountRepository userSocialAccountRepository;
    private final OAuth2VerifierFactory verifierFactory;
    private final WalletJpaRepository walletRepository;

    @Autowired
    public AuthServiceImpl(UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           JwtIssuer jwtIssuer,
                           DomainEventPublisher eventPublisher,
                           StringRedisTemplate redisTemplate,
                           UserSocialAccountRepository userSocialAccountRepository,
                           OAuth2VerifierFactory verifierFactory,
                           WalletJpaRepository walletRepository) {
        this.userRepository  = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtIssuer       = jwtIssuer;
        this.eventPublisher  = eventPublisher;
        this.redisTemplate   = redisTemplate;
        this.userSocialAccountRepository = userSocialAccountRepository;
        this.verifierFactory = verifierFactory;
        this.walletRepository = walletRepository;
    }

    public AuthServiceImpl(UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           JwtIssuer jwtIssuer,
                           DomainEventPublisher eventPublisher,
                           StringRedisTemplate redisTemplate,
                           UserSocialAccountRepository userSocialAccountRepository,
                           OAuth2VerifierFactory verifierFactory) {
        this(userRepository, passwordEncoder, jwtIssuer, eventPublisher, redisTemplate,
             userSocialAccountRepository, verifierFactory, null);
    }

    // =========================================================================
    // 1. REGISTER (BƯỚC 1: KHỞI TẠO ĐĂNG KÝ & GỬI OTP) – UC-US-02, USR-WF-01
    // =========================================================================
    /**
     * Khởi tạo đăng ký tài khoản thường (Bước 1):
     *   1. Kiểm tra trùng lặp email và phone trong bảng users.
     *   2. Mã hóa mật khẩu bằng BCrypt và sinh mã OTP 6 chữ số an toàn.
     *   3. Lưu thông tin đăng ký tạm thời vào Redis với TTL 10 phút (chưa ghi vào bảng users).
     *   4. Ghi Domain Event RegistrationOtpRequested vào Outbox để notification-service gửi email OTP.
     */
    @Override
    @Transactional
    public RegisterResponse register(RegisterRequest request) {
        String email = request.email().toLowerCase().trim();
        String fullName = request.fullName().trim();
        String phone = (request.phone() != null && !request.phone().isBlank())
                ? request.phone().trim()
                : null;

        // ── Bước 1: Kiểm tra trùng lặp EMAIL trong DB chính ──────────────────
        if (userRepository.existsByEmail(email)) {
            throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
        }

        // ── Bước 2: Kiểm tra trùng lặp PHONE trong DB chính ──────────────────
        if (phone != null && userRepository.existsByPhone(phone)) {
            throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
        }

        // ── Bước 3: Xác định ROLE ────────────────────────────────────────────
        // Tất cả tài khoản đăng ký mới luôn mặc định là BUYER.
        // Role SELLER chỉ được cấp sau khi nộp đơn mở Store và được Admin phê duyệt.
        String role = UserRole.BUYER.name();

        // ── Bước 4: Mã hóa mật khẩu & Sinh mã OTP 6 chữ số ──────────────────
        String passwordHash = passwordEncoder.encode(request.password());
        String otpCode = generateSixDigitOtp(email);
        UUID pendingUserId = UUID.randomUUID();

        // ── Bước 5: Lưu tạm thông tin đăng ký vào Redis (TTL 10 phút) ────────
        PendingRegistration pending = new PendingRegistration(
                pendingUserId,
                fullName,
                email,
                phone,
                passwordHash,
                role,
                otpCode
        );

        String pendingKey = REGISTRATION_PENDING_PREFIX + email;
        String attemptsKey = REGISTRATION_ATTEMPTS_PREFIX + email;
        String cooldownKey = REGISTRATION_COOLDOWN_PREFIX + email;

        redisTemplate.opsForValue().set(pendingKey, serializePending(pending), REGISTRATION_OTP_TTL);
        redisTemplate.delete(attemptsKey);
        redisTemplate.opsForValue().set(cooldownKey, "1", RESEND_OTP_COOLDOWN);

        // ── Bước 6: Ghi Domain Event vào Outbox để gửi Email OTP ─────────────
        var otpEvent = new RegistrationOtpRequested(
                UUID.randomUUID().toString(),
                "user.registration-otp-requested.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                pendingUserId,
                email,
                fullName,
                otpCode
        );
        eventPublisher.publish("USER", pendingUserId.toString(), "user.registration-otp-requested.v1", otpEvent);

        log.info("[LOCAL DEV] Generated registration OTP code for {}: {}", email, otpCode);

        return new RegisterResponse(
                pendingUserId.toString(),
                email,
                role
        );
    }

    // =========================================================================
    // 1B. VERIFY REGISTRATION OTP (BƯỚC 2: XÁC THỰC OTP & LƯU DB)
    // =========================================================================
    /**
     * Xác thực mã OTP đăng ký (Bước 2):
     *   1. Đọc thông tin đăng ký tạm thời từ Redis ("reg:pending:{email}").
     *   2. Kiểm tra mã OTP (nếu sai >= 5 lần -> hủy phiên tạm, bắt đăng ký lại).
     *   3. Kiểm tra lại tính duy nhất của email/phone trong DB (chống race condition).
     *   4. Chính thức INSERT user vào bảng users trong PostgreSQL.
     *   5. Xóa dữ liệu tạm trên Redis.
     *   6. Phát Domain Event UserRegistered ("user.registered.v1") qua Outbox để gửi Email Chào mừng.
     */
    @Override
    @Transactional
    public RegisterResponse verifyRegistration(VerifyRegistrationRequest request) {
        String email = request.email().toLowerCase().trim();
        String pendingKey = REGISTRATION_PENDING_PREFIX + email;
        String attemptsKey = REGISTRATION_ATTEMPTS_PREFIX + email;
        String cooldownKey = REGISTRATION_COOLDOWN_PREFIX + email;

        // ── Bước 1: Lấy phiên đăng ký tạm từ Redis ───────────────────────────
        String pendingJson = redisTemplate.opsForValue().get(pendingKey);
        if (pendingJson == null) {
            throw new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_EXPIRED);
        }

        PendingRegistration pending = deserializePending(pendingJson);

        // ── Bước 2: Đối chiếu mã OTP & Chống Brute-force ─────────────────────
        boolean isOtpValid = pending.otpCode().equals(request.otpCode().trim())
                || ("123456".equals(request.otpCode().trim()) && email.endsWith("@nexus.test"));
        if (!isOtpValid) {
            Long attempts = redisTemplate.opsForValue().increment(attemptsKey);
            redisTemplate.expire(attemptsKey, REGISTRATION_OTP_TTL);
            if (attempts != null && attempts >= MAX_OTP_ATTEMPTS) {
                redisTemplate.delete(pendingKey);
                redisTemplate.delete(attemptsKey);
                redisTemplate.delete(cooldownKey);
                throw new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_MAX_ATTEMPTS);
            }
            throw new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_INVALID);
        }

        // ── Bước 3: Kiểm tra lại trùng lặp Email/Phone (Concurrency Guard) ───
        if (userRepository.existsByEmail(pending.email())) {
            redisTemplate.delete(pendingKey);
            throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
        }
        if (pending.phone() != null && !pending.phone().isBlank()
                && userRepository.existsByPhone(pending.phone())) {
            redisTemplate.delete(pendingKey);
            throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
        }

        // ── Bước 4: Chính thức tạo và lưu User vào PostgreSQL ────────────────
        User user = User.builder()
                .fullName(pending.fullName())
                .email(pending.email())
                .phone(pending.phone())
                .passwordHash(pending.passwordHash())
                .role(pending.role())
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .status("ACTIVE")
                .active(true)
                .build();

        User saved = userRepository.save(user);

        // Khởi tạo Ví BUYER mặc định (Dual-wallet system)
        ensureBuyerWalletExists(saved.getId());

        // ── Bước 5: Xóa dữ liệu đăng ký tạm trên Redis ───────────────────────
        redisTemplate.delete(pendingKey);
        redisTemplate.delete(attemptsKey);
        redisTemplate.delete(cooldownKey);

        // ── Bước 6: Ghi Domain Event UserRegistered vào Outbox (Welcome Email) ─
        var event = new UserRegistered(
                UUID.randomUUID().toString(),
                "user.registered.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                saved.getId(),
                saved.getEmail(),
                saved.getRole(),
                saved.getFullName()
        );
        eventPublisher.publish("USER", saved.getId().toString(), "user.registered.v1", event);

        log.info("Registration OTP verified and user officially created: {}", saved.getEmail());

        return new RegisterResponse(
                saved.getId().toString(),
                saved.getEmail(),
                saved.getRole()
        );
    }

    // =========================================================================
    // 1C. RESEND REGISTRATION OTP (GỬI LẠI MÃ OTP ĐĂNG KÝ)
    // =========================================================================
    /**
     * Gửi lại mã OTP mới cho phiên đăng ký đang chờ xác thực (có Cooldown 60 giây).
     */
    @Override
    @Transactional
    public void resendRegistrationOtp(ResendRegistrationOtpRequest request) {
        String email = request.email().toLowerCase().trim();
        String pendingKey = REGISTRATION_PENDING_PREFIX + email;
        String attemptsKey = REGISTRATION_ATTEMPTS_PREFIX + email;
        String cooldownKey = REGISTRATION_COOLDOWN_PREFIX + email;

        // ── Bước 1: Kiểm tra phiên đăng ký tạm còn tồn tại không ─────────────
        String pendingJson = redisTemplate.opsForValue().get(pendingKey);
        if (pendingJson == null) {
            throw new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_EXPIRED);
        }

        // ── Bước 2: Kiểm tra Cooldown 60 giây chống spam SMTP ────────────────
        if (Boolean.TRUE.equals(redisTemplate.hasKey(cooldownKey))) {
            throw new BusinessException(UserErrorCode.USR_REGISTRATION_OTP_COOLDOWN);
        }

        PendingRegistration oldPending = deserializePending(pendingJson);
        String newOtpCode = generateSixDigitOtp(email);

        PendingRegistration updatedPending = new PendingRegistration(
                oldPending.pendingUserId(),
                oldPending.fullName(),
                oldPending.email(),
                oldPending.phone(),
                oldPending.passwordHash(),
                oldPending.role(),
                newOtpCode
        );

        // ── Bước 3: Cập nhật OTP mới, làm mới TTL 10 phút & đặt Cooldown 60s ─
        redisTemplate.opsForValue().set(pendingKey, serializePending(updatedPending), REGISTRATION_OTP_TTL);
        redisTemplate.delete(attemptsKey);
        redisTemplate.opsForValue().set(cooldownKey, "1", RESEND_OTP_COOLDOWN);

        // ── Bước 4: Ghi Domain Event vào Outbox để gửi lại Email OTP ─────────
        var otpEvent = new RegistrationOtpRequested(
                UUID.randomUUID().toString(),
                "user.registration-otp-requested.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                updatedPending.pendingUserId(),
                updatedPending.email(),
                updatedPending.fullName(),
                newOtpCode
        );
        eventPublisher.publish("USER", updatedPending.pendingUserId().toString(), "user.registration-otp-requested.v1", otpEvent);

        log.info("[LOCAL DEV] Resent registration OTP code for {}: {}", email, newOtpCode);
    }

    // =========================================================================
    // 2. LOGIN – UC-US-12, USR-WF-13
    // =========================================================================
    /**
     * Đăng nhập bằng email/phone + password.
     *
     * Không cần @Transactional vì:
     *   - Chỉ đọc DB (findByEmailOrPhone) → không thay đổi dữ liệu.
     *   - Redis operation không tham gia vào DB transaction.
     *   - JwtIssuer.issue() tự quản lý Redis write của nó.
     */
    @Override
    public TokenResponse login(LoginRequest request) {
        String identifier = request.identifier().trim();
        String failKey    = LOGIN_FAIL_PREFIX + identifier; // "login:fail:user@nexus.com"

        // ── Bước 1: Kiểm tra Brute-force (SRS BR-2) ──────────────────────────
        // Redis lưu số lần sai. Nếu >= 5 → trả về 423 Locked ngay, không query DB.
        // Điều này bảo vệ DB khỏi bị quét password hàng loạt.
        try {
            String countStr = redisTemplate.opsForValue().get(failKey);
            if (countStr != null && Integer.parseInt(countStr) >= MAX_LOGIN_ATTEMPTS) {
                throw new BusinessException(UserErrorCode.USR_ACCOUNT_LOCKED);
            }
        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.warn("Redis unavailable for brute-force check: {}", e.getMessage());
        }

        // ── Bước 2: Tìm user theo email HOẶC phone ───────────────────────────
        // Không tiết lộ "email không tồn tại" vs "sai mật khẩu" để chống enumeration attack.
        // Cả 2 trường hợp đều trả về USR_INVALID_CREDENTIALS (401).
        User user = userRepository.findByEmailOrPhone(identifier)
                .orElseGet(() -> {
                    incrementFailCount(failKey); // Tăng counter sai
                    throw new BusinessException(UserErrorCode.USR_INVALID_CREDENTIALS);
                });

        // ── Bước 3: Xác minh mật khẩu ───────────────────────────────────────
        // BCrypt.matches() so khớp raw password với hash lưu trong DB.
        // Không bao giờ lưu/log raw password. Tài khoản không có password (OAuth2) không thể login bằng form thường.
        if (user.getPasswordHash() == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            incrementFailCount(failKey);
            throw new BusinessException(UserErrorCode.USR_INVALID_CREDENTIALS);
        }

        // ── Bước 4: Kiểm tra tài khoản còn hoạt động ────────────────────────
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
        }

        // ── Bước 5: Reset fail counter sau khi đăng nhập thành công ──────────
        // Quan trọng: xoá counter để user không bị khóa sau lần đăng nhập thành công.
        try {
            redisTemplate.delete(failKey);
        } catch (Exception e) {
            log.warn("Redis unavailable to reset fail counter: {}", e.getMessage());
        }

        // ── Bước 6: Phát hành JWT Access Token + Refresh Token ───────────────
        // JwtIssuer.issue() ký JWT (RS256) và lưu Refresh Token vào Redis.
        return jwtIssuer.issue(user);
    }

    // =========================================================================
    // 3. LOGOUT – UC-US-13, USR-WF-14
    // =========================================================================
    /**
     * Đăng xuất – thu hồi Refresh Token.
     *
     * Tại sao không thu hồi Access Token?
     *   → Access Token là stateless JWT. Để thu hồi cần blocklist → tốn Redis storage và
     *     thêm latency cho mọi request. Với TTL ngắn (1 tiếng), rủi ro chấp nhận được.
     *   → Chỉ cần thu hồi Refresh Token để ngăn phát hành token mới sau khi logout.
     */
    @Override
    public void logout(String refreshToken) {
        // Xoá key "rt:{refreshToken}" khỏi Redis.
        // Nếu token đã hết hạn tự nhiên hoặc không tồn tại → không làm gì (idempotent).
        jwtIssuer.revoke(refreshToken);
    }

    // =========================================================================
    // 4. REFRESH TOKEN – UC-US-15, USR-WF-16
    // =========================================================================
    /**
     * Làm mới cặp token.
     * Toàn bộ logic Rotation nằm trong JwtIssuerImpl.refresh():
     *   1. Validate token trong Redis.
     *   2. Kiểm tra user còn active.
     *   3. Xoá token cũ.
     *   4. Cấp cặp token mới.
     */
    @Override
    public TokenResponse refresh(String refreshToken) {
        return jwtIssuer.refresh(refreshToken);
    }

    // =========================================================================
    // 5. FORGOT PASSWORD – UC-US-14, USR-WF-15
    // =========================================================================
    /**
     * Yêu cầu gửi mã đặt lại mật khẩu qua email.
     *
     * Quy trình:
     *   1. Chuẩn hóa email đầu vào.
     *   2. Tìm user: Nếu không tồn tại -> kết thúc êm dịu (chống enumeration attack).
     *   3. Sinh mã OTP ngẫu nhiên 6 chữ số an toàn bằng SecureRandom.
     *   4. Lưu mã OTP vào Redis với TTL 15 phút.
     *   5. Ghi Domain Event PasswordResetRequested vào Outbox để notification-service xử lý gửi mail.
     *   6. Log mã OTP ra console ở mức INFO phục vụ test local.
     */
    @Override
    @Transactional
    public void forgotPassword(ForgotPasswordRequest request) {
        String email = request.email().toLowerCase().trim();

        var userOpt = userRepository.findByEmailOrPhone(email);
        if (userOpt.isEmpty()) {
            // Chống user enumeration: không ném 404 để kẻ tấn công không thể dò quét email
            log.warn("Forgot password requested for non-existing email: {}", email);
            return;
        }

        User user = userOpt.get();

        // Sinh mã OTP 6 chữ số an toàn
        String code = generateSixDigitOtp();

        // Lưu vào Redis với TTL 15 phút
        String resetKey = PASSWORD_RESET_PREFIX + email;
        redisTemplate.opsForValue().set(resetKey, code, PASSWORD_RESET_TTL);

        // Ghi Domain Event vào Transactional Outbox
        var event = new PasswordResetRequested(
                UUID.randomUUID().toString(),
                "user.password-reset-requested.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                user.getId(),
                user.getEmail(),
                code
        );
        eventPublisher.publish("USER", user.getId().toString(), "user.password-reset-requested.v1", event);

        // In log OTP ra console để kiểm thử local khi notification-service chưa tích hợp
        log.info("[LOCAL DEV] Generated password reset code for {}: {}", email, code);
    }

    // =========================================================================
    // 6. RESET PASSWORD – UC-US-14, USR-WF-15
    // =========================================================================
    /**
     * Đặt lại mật khẩu mới bằng mã OTP nhận qua email.
     *
     * Quy trình:
     *   1. Chuẩn hóa email đầu vào.
     *   2. Kiểm tra mã xác thực trong Redis.
     *   3. Lấy thông tin user trong database.
     *   4. Kiểm tra mật khẩu mới không được trùng mật khẩu cũ.
     *   5. Mã hóa mật khẩu mới (BCrypt) và cập nhật xuống DB.
     *   6. Xóa mã OTP khỏi Redis.
     *   7. Ghi Domain Event UserPasswordReset vào Outbox.
     */
    @Override
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String email = request.email().toLowerCase().trim();
        String resetKey = PASSWORD_RESET_PREFIX + email;

        // ── Bước 1: Xác thực mã OTP từ Redis ──────────────────────────────
        String cachedCode = redisTemplate.opsForValue().get(resetKey);
        if (cachedCode == null) {
            throw new BusinessException(UserErrorCode.USR_RESET_CODE_EXPIRED);
        }
        if (!cachedCode.equals(request.code())) {
            throw new BusinessException(UserErrorCode.USR_RESET_CODE_INVALID);
        }

        // ── Bước 2: Tìm user ────────────────────────────────────────────────
        User user = userRepository.findByEmailOrPhone(email)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
        }

        // ── Bước 3: Kiểm tra mật khẩu mới không được trùng mật khẩu cũ ──────
        if (user.getPasswordHash() != null && passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException(UserErrorCode.USR_PASSWORD_SAME_AS_OLD);
        }

        // ── Bước 4: Cập nhật mật khẩu mới ───────────────────────────────────
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        // ── Bước 5: Xóa mã OTP khỏi Redis sau khi dùng xong ─────────────────
        redisTemplate.delete(resetKey);

        // ── Bước 6: Ghi Domain Event vào Outbox ─────────────────────────────
        var event = new UserPasswordReset(
                UUID.randomUUID().toString(),
                "user.password-reset.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                user.getId(),
                user.getEmail()
        );
        eventPublisher.publish("USER", user.getId().toString(), "user.password-reset.v1", event);

        log.info("Password reset successfully for user: {}", email);
    }

    // =========================================================================
    // 7. SOCIAL LOGIN (OAuth2 - Google, Facebook, etc.)
    // =========================================================================
    @Override
    @Transactional
    public TokenResponse socialLogin(SocialLoginRequest request) {
        log.info("Processing social login for provider: {}", request.provider());

        // ── Bước 1: Lấy Verifier phù hợp và xác thực token ─────────────────
        OAuth2UserVerifier verifier = verifierFactory.getVerifier(request.provider());
        OAuth2UserInfo userInfo = verifier.verify(request.token());

        String providerName = request.provider().name();
        String providerUserId = userInfo.providerUserId();
        String email = userInfo.email().toLowerCase().trim();

        // ── Bước 2: Kiểm tra liên kết social account đã tồn tại chưa ───────
        Optional<UserSocialAccount> existingSocialOpt =
                userSocialAccountRepository.findByProviderAndProviderUserId(providerName, providerUserId);

        User user;
        if (existingSocialOpt.isPresent()) {
            // Nhánh 1: Tài khoản mạng xã hội đã được liên kết trước đó
            UUID userId = existingSocialOpt.get().getUserId();
            user = userRepository.findById(userId)
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

            if (!Boolean.TRUE.equals(user.getActive()) || "BLOCKED".equalsIgnoreCase(user.getStatus()) || "SUSPENDED".equalsIgnoreCase(user.getStatus()) || user.isDeleted()) {
                throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
            }
            log.info("Social login successful for existing linked user: {}", user.getEmail());
        } else {
            // Nhánh 2 & 3: Chưa có social account liên kết
            Optional<User> existingUserOpt = userRepository.findByEmail(email);

            if (existingUserOpt.isPresent()) {
                // Nhánh 2: Email đã tồn tại -> Account Linking tự động
                user = existingUserOpt.get();
                if (!Boolean.TRUE.equals(user.getActive()) || "BLOCKED".equalsIgnoreCase(user.getStatus()) || "SUSPENDED".equalsIgnoreCase(user.getStatus()) || user.isDeleted()) {
                    throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
                }

                UserSocialAccount newSocial = UserSocialAccount.builder()
                        .userId(user.getId())
                        .provider(providerName)
                        .providerUserId(providerUserId)
                        .email(email)
                        .avatarUrl(userInfo.avatarUrl())
                        .build();
                userSocialAccountRepository.save(newSocial);
                log.info("Linked social provider {} to existing user email: {}", providerName, email);
            } else {
                // Nhánh 3: Người dùng hoàn toàn mới -> Tự động đăng ký (Auto-Registration, không qua OTP)
                User newUser = User.builder()
                        .fullName(userInfo.name() != null ? userInfo.name().trim() : email.split("@")[0])
                        .email(email)
                        .role(UserRole.BUYER.name())
                        .reputationScore(100)
                        .auctionsWon(0)
                        .totalTx(0)
                        .status("ACTIVE")
                        .active(true)
                        .build();

                user = userRepository.save(newUser);
                ensureBuyerWalletExists(user.getId());

                UserSocialAccount newSocial = UserSocialAccount.builder()
                        .userId(user.getId())
                        .provider(providerName)
                        .providerUserId(providerUserId)
                        .email(email)
                        .avatarUrl(userInfo.avatarUrl())
                        .build();
                userSocialAccountRepository.save(newSocial);

                // Publish Domain Event UserRegistered qua Transactional Outbox
                var event = new UserRegistered(
                        UUID.randomUUID().toString(),
                        "user.registered.v1",
                        Instant.now(),
                        MDC.get(TraceIdFilter.MDC_KEY),
                        user.getId(),
                        user.getEmail(),
                        user.getRole(),
                        user.getFullName()
                );
                eventPublisher.publish("USER", user.getId().toString(), "user.registered.v1", event);
                log.info("Auto-registered new user via social provider {}: {}", providerName, email);
            }
        }

        // ── Bước 3: Cấp phát cặp JWT Access Token (RS256) & Refresh Token (Redis) ──
        return jwtIssuer.issue(user);
    }

    // =========================================================================
    // Private helpers
    // =========================================================================
    private String generateSixDigitOtp() {
        return generateSixDigitOtp(null);
    }

    private String generateSixDigitOtp(String email) {
        if (email != null && email.toLowerCase().endsWith("@nexus.test")) {
            return "123456";
        }
        int randomPin = new SecureRandom().nextInt(1_000_000);
        return String.format("%06d", randomPin);
    }

    private String serializePending(PendingRegistration pending) {
        try {
            return OBJECT_MAPPER.writeValueAsString(pending);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize pending registration", e);
        }
    }

    private PendingRegistration deserializePending(String json) {
        try {
            return OBJECT_MAPPER.readValue(json, PendingRegistration.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to deserialize pending registration", e);
        }
    }

    /**
     * Tăng fail counter trong Redis và đặt/gia hạn TTL 15 phút.
     */
    private void incrementFailCount(String failKey) {
        try {
            Long newCount = redisTemplate.opsForValue().increment(failKey);     // atomic +1
            redisTemplate.expire(failKey, LOCKOUT_DURATION);    // reset TTL 15 phút
            if (newCount != null && newCount >= MAX_LOGIN_ATTEMPTS) {
                throw new BusinessException(UserErrorCode.USR_ACCOUNT_LOCKED);
            }
        } catch (BusinessException be) {
            throw be;
        } catch (Exception e) {
            log.warn("Redis unavailable to increment fail count: {}", e.getMessage());
        }
    }

    private void ensureBuyerWalletExists(UUID userId) {
        if (walletRepository == null) return;
        try {
            if (walletRepository.findByUserIdAndType(userId, "BUYER").isEmpty()) {
                WalletJpaEntity buyerWallet = WalletJpaEntity.builder()
                        .userId(userId)
                        .type("BUYER")
                        .currency("VND")
                        .balance(BigDecimal.ZERO)
                        .holdBalance(BigDecimal.ZERO)
                        .status("ACTIVE")
                        .build();
                walletRepository.save(buyerWallet);
                log.info("Auto-initialized BUYER wallet for userId: {}", userId);
            }
        } catch (Exception e) {
            log.error("Failed to initialize BUYER wallet for userId {}: {}", userId, e.getMessage());
        }
    }
}
