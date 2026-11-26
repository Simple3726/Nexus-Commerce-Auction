package com.nexus.user.infrastructure.security;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.TokenResponse;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

/**
 * Triển khai JwtIssuer port – cầu nối giữa application layer và hạ tầng bảo mật Nimbus/Redis.
 *
 * Trách nhiệm:
 *   1. issue()   → Tạo Access Token (JWT RS256) + Refresh Token (UUID lưu Redis).
 *   2. refresh() → Refresh Token Rotation: xác thực token cũ → thu hồi → tạo cặp token mới.
 *   3. revoke()  → Xóa Refresh Token khỏi Redis (dùng cho logout).
 *
 * Redis Key Pattern:
 *   "rt:{refreshToken}" → "{userId}:{role}"  (TTL = REFRESH_TOKEN_TTL)
 */
@Component
public class JwtIssuerImpl implements JwtIssuer {

    // Redis key prefix để phân biệt với các key khác trong cùng Redis instance
    private static final String RT_PREFIX      = "rt:";

    // TTL mặc định của Refresh Token: 7 ngày (đồng bộ với Use Case Spec)
    private static final Duration REFRESH_TOKEN_TTL = Duration.ofDays(7);

    // In-memory fallback for local dev when Redis is not running
    private static final java.util.Map<String, String> localRefreshTokenStore = new java.util.concurrent.ConcurrentHashMap<>();

    // Dependencies
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(JwtIssuerImpl.class);
    private final JwtEncoder          jwtEncoder;         // Nimbus – ký JWT bằng RSA Private Key
    private final StringRedisTemplate redisTemplate;      // Lưu trữ Refresh Token
    private final UserRepository      userRepository;     // Dùng khi refresh: kiểm tra user còn active

    // Đọc TTL của Access Token từ application.yml → nexus.jwt.access-token-ttl-seconds: 1800 (30 phút)
    @Value("${nexus.jwt.access-token-ttl-seconds:1800}")
    private long accessTokenTtlSeconds;

    public JwtIssuerImpl(JwtEncoder jwtEncoder,
                         StringRedisTemplate redisTemplate,
                         UserRepository userRepository) {
        this.jwtEncoder     = jwtEncoder;
        this.redisTemplate  = redisTemplate;
        this.userRepository = userRepository;
    }

    // ─────────────────────────────────────────────────────────────────────
    // 1. issue() – Tạo cặp token mới sau khi Login / Register thành công
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Tạo Access Token (JWT) + Refresh Token và lưu vào Redis.
     *
     * @param user Domain model User (đã được xác thực)
     * @return TokenResponse { accessToken, refreshToken, expiresIn }
     *
     * Luồng xử lý (USR-WF-13 Login - Bước 5):
     *   1. Xác định thời điểm iat (issuedAt) và exp (expiredAt).
     *   2. Build JwtClaimsSet với các claim chuẩn:
     *      - "sub"   : userId.toString() → dùng bởi CurrentUser.id(auth) trong nexus-common
     *      - "email" : email của user
     *      - "role"  : vai trò (BUYER / SELLER / ADMIN)
     *   3. Ký bằng JwtEncoder (NimbusJwtEncoder RS256).
     *   4. Sinh Refresh Token = UUID ngẫu nhiên (không phải JWT để dễ thu hồi).
     *   5. Lưu vào Redis: key = "rt:{uuid}" → value = "{userId}:{role}", TTL = 7 ngày.
     */
    @Override
    public TokenResponse issue(User user) {
        Instant now = Instant.now();

        // 2. Tạo JWT claims
        JwtClaimsSet.Builder claimsBuilder = JwtClaimsSet.builder()
                .issuer("nexus-user-service")                           // iss: định danh issuer
                .issuedAt(now)                                          // iat
                .expiresAt(now.plusSeconds(accessTokenTtlSeconds))      // exp
                .subject(user.getId().toString())                       // sub = userId (UUID string)
                .claim("email", user.getEmail())
                .claim("role", user.getRole());

        if (user.getFullName() != null && !user.getFullName().isBlank()) {
            claimsBuilder.claim("name", user.getFullName());
            claimsBuilder.claim("fullName", user.getFullName());
        }
        if (user.getAlias() != null && !user.getAlias().isBlank()) {
            claimsBuilder.claim("alias", user.getAlias());
        }
        if (user.getAvatarUrl() != null && !user.getAvatarUrl().isBlank()) {
            // NEVER put large base64 data URIs into JWT claims, as they bloat the Authorization header to 100KB+
            // and cause Tomcat/Node/Vite to reject every single request with HTTP 400 Bad Request or HTTP 431!
            if (!user.getAvatarUrl().startsWith("data:") && user.getAvatarUrl().length() < 1000) {
                claimsBuilder.claim("avatar", user.getAvatarUrl());
            }
        }

        JwtClaimsSet claims = claimsBuilder.build();

        // 3. Ký JWT bằng thuật toán RS256 (Nimbus dùng Private Key từ JWKSource)
        String accessToken = jwtEncoder.encode(
                JwtEncoderParameters.from(
                        JwsHeader.with(org.springframework.security.oauth2.jose.jws.SignatureAlgorithm.RS256).build(),
                        claims
                )
        ).getTokenValue();

        // 4 & 5. Sinh và lưu Refresh Token vào Redis
        String refreshToken = generateAndStoreRefreshToken(user.getId(), user.getRole());

        return new TokenResponse(accessToken, refreshToken, accessTokenTtlSeconds);
    }

    // ─────────────────────────────────────────────────────────────────────
    // 2. refresh() – Refresh Token Rotation (UC-US-15 / USR-WF-16)
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Làm mới cặp token với cơ chế Refresh Token Rotation.
     *
     * Refresh Token Rotation nghĩa là:
     *   - Mỗi lần refresh, Refresh Token cũ bị XÓA khỏi Redis.
     *   - Một cặp Access Token + Refresh Token HOÀN TOÀN MỚI được tạo ra.
     *   - Nếu kẻ tấn công đánh cắp Refresh Token và dùng nó, phiên làm việc
     *     hợp lệ của user sẽ thất bại → phát hiện đánh cắp token.
     *
     * @param refreshToken Refresh Token hiện tại (nhận từ header X-Refresh-Token)
     * @return TokenResponse mới
     * @throws BusinessException USR_INVALID_REFRESH_TOKEN nếu token không tồn tại/hết hạn
     */
    @Override
    public TokenResponse refresh(String refreshToken) {
        // 1. Atomically consume refresh token (single-use rotation across Redis and local fallback)
        String redisKey = RT_PREFIX + refreshToken;
        String storedValue = null;
        try {
            storedValue = redisTemplate.opsForValue().getAndDelete(redisKey);
            if (storedValue == null) {
                storedValue = redisTemplate.opsForValue().get(redisKey);
                if (storedValue != null) {
                    redisTemplate.delete(redisKey);
                }
            }
        } catch (Exception e) {
            log.warn("Redis unavailable during token refresh: {}", e.getMessage());
        }

        String localValue = localRefreshTokenStore.remove(refreshToken);
        if (storedValue == null) {
            storedValue = localValue;
        }

        if (storedValue == null) {
            // Token không tìm thấy trong Redis = đã hết hạn hoặc đã bị thu hồi
            throw new BusinessException(UserErrorCode.USR_INVALID_REFRESH_TOKEN);
        }

        // 2. Parse value: "{userId}:{role}"
        String[] parts = storedValue.split(":", 2);
        UUID userId = UUID.fromString(parts[0]);
        String role = parts[1];

        // 3. Kiểm tra user vẫn còn active trong DB
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
        }

        // 4. Tạo cặp token mới và trả về (token cũ đã được tiêu thụ nguyên tử ở bước 1)
        return issue(user);
    }

    // ─────────────────────────────────────────────────────────────────────
    // 3. revoke() – Thu hồi Refresh Token khi Logout (UC-US-13 / USR-WF-14)
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Xóa Refresh Token khỏi Redis → phiên làm việc kết thúc phía server.
     *
     * Sau khi xóa, nếu client cố dùng Refresh Token cũ để refresh → sẽ nhận 401.
     * Access Token vẫn còn hiệu lực cho đến khi hết TTL (1 tiếng) – đây là hành vi
     * bình thường của stateless JWT, chấp nhận được với TTL ngắn.
     *
     * @param refreshToken Refresh Token cần thu hồi
     */
    @Override
    public void revoke(String refreshToken) {
        localRefreshTokenStore.remove(refreshToken);
        // Xóa key khỏi Redis. Nếu token không tồn tại (đã hết hạn) → không làm gì thêm.
        try {
            redisTemplate.delete(RT_PREFIX + refreshToken);
        } catch (Exception e) {
            log.warn("Redis unavailable during token revoke: {}", e.getMessage());
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // Private Helper
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Sinh UUID ngẫu nhiên làm Refresh Token và lưu vào Redis với TTL 7 ngày.
     *
     * Value lưu trong Redis: "{userId}:{role}" – đủ thông tin để tái tạo Access Token
     * mà không cần truy vấn DB (fast path). Việc kiểm tra active vẫn cần DB call
     * ở refresh() để đảm bảo an toàn.
     *
     * @param userId UUID của user
     * @param role   Vai trò hiện tại của user
     * @return Refresh Token string (UUID)
     */
    private String generateAndStoreRefreshToken(UUID userId, String role) {
        String refreshToken = UUID.randomUUID().toString();
        String redisKey     = RT_PREFIX + refreshToken;
        String redisValue   = userId.toString() + ":" + role;

        localRefreshTokenStore.put(refreshToken, redisValue);
        try {
            redisTemplate.opsForValue().set(redisKey, redisValue, REFRESH_TOKEN_TTL);
        } catch (Exception e) {
            log.warn("Redis unavailable to store refresh token in local dev: {}", e.getMessage());
        }
        return refreshToken;
    }
}

