package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.UserSocialAccountRepository;
import com.nexus.user.domain.event.PasswordResetRequested;
import com.nexus.user.domain.event.UserPasswordReset;
import com.nexus.user.domain.event.UserRegistered;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserRole;
import com.nexus.user.domain.model.UserSocialAccount;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.security.oauth2.OAuth2VerifierFactory;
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
 *   - KHÔNG import bất cứ gì từ infrastructure (JPA, Redis, JdbcTemplate...) trực tiếp.
 *   - Giao tiếp với infra hoàn toàn qua PORTS (interface).
 *   - Mọi exception nghiệp vụ đều là BusinessException(UserErrorCode) để GlobalExceptionHandler xử lý.
 */
@Slf4j
@Service
public class AuthServiceImpl implements AuthService {

    // ─── Hằng số cho Brute-force Protection ──────────────────────────────
    /** Số lần sai tối đa trước khi khoá tài khoản (SRS BR-2). */
    private static final int MAX_LOGIN_ATTEMPTS = 5;

    /** Thời gian khoá sau khi vượt ngưỡng. Redis key sẽ tự xoá sau khoảng này. */
    private static final Duration LOCKOUT_DURATION = Duration.ofMinutes(15);

    /** Prefix Redis key cho fail counter: "login:fail:{identifier}" */
    private static final String LOGIN_FAIL_PREFIX = "login:fail:";

    /** Prefix Redis key cho mã đặt lại mật khẩu: "pwd:reset:{email}" */
    private static final String PASSWORD_RESET_PREFIX = "pwd:reset:";

    /** Thời hạn tồn tại của mã OTP đặt lại mật khẩu (15 phút). */
    private static final Duration PASSWORD_RESET_TTL = Duration.ofMinutes(15);

    // ─── Dependencies (inject qua constructor – không dùng @Autowired trực tiếp) ──
    private final UserRepository     userRepository;
    private final PasswordEncoder    passwordEncoder;
    private final JwtIssuer          jwtIssuer;
    private final DomainEventPublisher eventPublisher;
    private final StringRedisTemplate redisTemplate;
    private final UserSocialAccountRepository userSocialAccountRepository;
    private final OAuth2VerifierFactory verifierFactory;

    @Autowired
    public AuthServiceImpl(UserRepository userRepository,
                           PasswordEncoder passwordEncoder,
                           JwtIssuer jwtIssuer,
                           DomainEventPublisher eventPublisher,
                           StringRedisTemplate redisTemplate,
                           UserSocialAccountRepository userSocialAccountRepository,
                           OAuth2VerifierFactory verifierFactory) {
        this.userRepository  = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtIssuer       = jwtIssuer;
        this.eventPublisher  = eventPublisher;
        this.redisTemplate   = redisTemplate;
        this.userSocialAccountRepository = userSocialAccountRepository;
        this.verifierFactory = verifierFactory;
    }

    // =========================================================================
    // 1. REGISTER – UC-US-02, USR-WF-01
    // =========================================================================
    /**
     * Đăng ký tài khoản mới.
     *
     * @Transactional đảm bảo 2 thao tác xảy ra trong CÙNG 1 database transaction:
     *   1. INSERT INTO users (...)
     *   2. INSERT INTO outbox_event (...)
     *
     * Nếu một trong hai thất bại → cả 2 bị rollback → KHÔNG có trạng thái bất nhất.
     * Đây là cốt lõi của Transactional Outbox Pattern (ADR-0001, SRS 2.8).
     */
    @Override
    @Transactional
    public RegisterResponse register(RegisterRequest request) {

        // ── Bước 1: Kiểm tra trùng lặp EMAIL ────────────────────────────────
        // Tại sao kiểm tra riêng email/phone thay vì để DB báo lỗi constraint?
        //   → DB chỉ báo lỗi dạng DataIntegrityViolationException mơ hồ.
        //   → Kiểm tra trước cho phép trả về mã lỗi USR_EMAIL_ALREADY_EXISTS
        //     thay vì COMMON_INTERNAL (500) không thân thiện với API consumer.
        if (userRepository.existsByEmail(request.email().toLowerCase().trim())) {
            throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
        }

        // ── Bước 2: Kiểm tra trùng lặp PHONE ────────────────────────────────
        // Phone là optional (có thể null), chỉ kiểm tra khi được cung cấp.
        if (request.phone() != null && !request.phone().isBlank()
                && userRepository.existsByPhone(request.phone())) {
            throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
        }

        // ── Bước 3: Xác định ROLE ────────────────────────────────────────────
        // sellerType != null nghĩa là người dùng muốn đăng ký làm SELLER.
        // Mặc định là BUYER nếu không cung cấp.
        String role = (request.sellerType() != null && !request.sellerType().isBlank())
                ? UserRole.SELLER.name()
                : UserRole.BUYER.name();

        // ── Bước 4: Build domain model User ──────────────────────────────────
        // User là POJO thuần (domain model) – không phụ thuộc JPA.
        // passwordEncoder.encode() gọi BCrypt với 10 rounds → an toàn chống brute-force offline.
        // Email được normalize (lowercase + trim) để tránh tài khoản trùng do khác chữ hoa.
        User user = User.builder()
                .fullName(request.fullName().trim())
                .email(request.email().toLowerCase().trim())
                .phone(request.phone())
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(role)
                .reputationScore(100)   // default theo SRS (điểm uy tín khởi đầu)
                .auctionsWon(0)
                .totalTx(0)
                .active(true)
                .build();

        // ── Bước 5: Lưu xuống DB ─────────────────────────────────────────────
        // UserRepositoryAdapter.save() gọi JPA → INSERT INTO users.
        // Trả về user đã có ID (UUID do DB sinh qua gen_random_uuid()).
        User saved = userRepository.save(user);

        // ── Bước 6: Ghi Domain Event vào Outbox ──────────────────────────────
        // CÙNG TRANSACTION với bước 5 → ACID đảm bảo:
        //   - Nếu INSERT users thành công nhưng INSERT outbox_event thất bại → rollback cả 2.
        //   - Không bao giờ có user trong DB mà không có event trong outbox.
        var event = new UserRegistered(
                UUID.randomUUID().toString(),       // eventId: unique id của event row
                "user.registered.v1",               // eventType: tên event theo convention
                Instant.now(),                      // occurredAt: thời điểm xảy ra
                MDC.get(TraceIdFilter.MDC_KEY),     // traceId: lấy từ X-Trace-Id header
                saved.getId(),                      // userId
                saved.getEmail(),                   // email
                saved.getRole(),                    // role
                saved.getFullName()                 // fullName
        );
        eventPublisher.publish("USER", saved.getId().toString(), "user.registered.v1", event);

        // ── Bước 7: Trả về response ──────────────────────────────────────────
        return new RegisterResponse(
                saved.getId().toString(),
                saved.getEmail(),
                saved.getRole()
        );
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
        int randomPin = new SecureRandom().nextInt(1_000_000);
        String code = String.format("%06d", randomPin);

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
                // Nhánh 3: Người dùng hoàn toàn mới -> Tự động đăng ký (Auto-Registration)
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
    /**
     * Tăng fail counter trong Redis và đặt/gia hạn TTL 15 phút.
     *
     * Tại sao reset TTL mỗi lần thất bại?
     *   → Nếu attacker cố gắng liên tục, cửa sổ 15 phút luôn bị đẩy xa hơn.
     *   → Chỉ khi dừng thử 15 phút liên tục thì counter mới tự xoá.
     *   → Đây là "sliding window" rate limiting đơn giản bằng Redis.
     *
     * increment() là atomic trong Redis → không bị race condition dù nhiều request đồng thời.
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
}

