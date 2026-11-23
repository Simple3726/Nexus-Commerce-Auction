package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Issues and verifies backend-only HMAC-SHA256 address verification evidence tokens.
 * Enforces a minimum 256-bit (32-byte) signing secret, strict {@code kid} pinning,
 * actor/purpose/provider/placeId/fingerprint/catalogVersion binding, and constant-time checks.
 */
@Component
public class AddressVerificationTokenService {

    public static final int MAX_TOKEN_LENGTH = 2048;
    public static final int MIN_SECRET_LENGTH_BYTES = 32;
    public static final String PURPOSE_USER_ADDRESS = "USER_ADDRESS";
    public static final String PURPOSE_STORE_REGISTRATION = "STORE_REGISTRATION";
    public static final String PURPOSE_SELLER_REGISTRATION = "SELLER_REGISTRATION";

    public static final Set<String> ALLOWED_PURPOSES = Set.of(
            PURPOSE_USER_ADDRESS,
            PURPOSE_STORE_REGISTRATION,
            PURPOSE_SELLER_REGISTRATION
    );

    private static final String ALG_HS256 = "HS256";
    private static final String TYP_AVT = "AVT";
    private static final Base64.Encoder B64_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_DECODER = Base64.getUrlDecoder();

    private final AddressVerificationProperties properties;
    private final Clock clock;
    private final ObjectMapper objectMapper;

    @Autowired
    public AddressVerificationTokenService(AddressVerificationProperties properties) {
        this(properties, Clock.systemUTC(), new ObjectMapper());
    }

    public AddressVerificationTokenService(
            AddressVerificationProperties properties,
            Clock clock,
            ObjectMapper objectMapper
    ) {
        this.properties = properties;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public boolean isSigningConfigured() {
        return hasValidSecret(properties.getHmacSecret()) && properties.getEvidenceTtlSeconds() > 0;
    }

    public IssuedVerificationToken mintToken(
            UUID actorId,
            String purpose,
            String provider,
            String placeId,
            String fingerprint,
            String catalogVersion
    ) {
        String activeSecret = normalizedSecret(properties.getHmacSecret());
        if (!hasValidSecret(activeSecret)) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification signing secret is not configured or below 256-bit minimum"
            );
        }
        long ttl = properties.getEvidenceTtlSeconds();
        if (ttl <= 0) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification token TTL must be positive"
            );
        }
        if (actorId == null) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    "Authenticated user is required to issue address verification token"
            );
        }

        String normalizedPurpose = validateAllowedPurpose(purpose);
        String normProvider = requireNonBlank(provider, "provider").toUpperCase(Locale.ROOT);
        String normPlaceId = requireNonBlank(placeId, "placeId");
        String normFingerprint = requireNonBlank(fingerprint, "fingerprint");
        String normCatalog = requireNonBlank(catalogVersion, "catalogVersion");

        String kid = resolveActiveKid();

        long iat = clock.instant().getEpochSecond();
        long exp = iat + ttl;
        String jti = UUID.randomUUID().toString();

        try {
            TokenHeader header = new TokenHeader(ALG_HS256, TYP_AVT, kid);
            TokenPayload payload = new TokenPayload(
                    actorId.toString(),
                    normalizedPurpose,
                    normProvider,
                    normPlaceId,
                    normFingerprint,
                    normCatalog,
                    iat,
                    exp,
                    jti
            );

            String headerB64 = B64_ENCODER.encodeToString(objectMapper.writeValueAsBytes(header));
            String payloadB64 = B64_ENCODER.encodeToString(objectMapper.writeValueAsBytes(payload));
            String signingInput = headerB64 + "." + payloadB64;
            byte[] signature = hmacSha256(activeSecret, signingInput);
            String sigB64 = B64_ENCODER.encodeToString(signature);
            return new IssuedVerificationToken(signingInput + "." + sigB64, Instant.ofEpochSecond(exp), jti);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign address verification token", ex);
        }
    }

    public VerifiedTokenClaims verifyToken(
            String rawToken,
            UUID expectedActorId,
            String expectedPurpose,
            String expectedProvider,
            String expectedPlaceId,
            String expectedFingerprint,
            String expectedCatalogVersion
    ) {
        if (!hasValidSecret(properties.getHmacSecret())) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification signing secret is not configured or below 256-bit minimum"
            );
        }
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > MAX_TOKEN_LENGTH) {
            throw tampered("Address verification token is missing, malformed, or exceeds maximum length");
        }
        String trimmed = rawToken.trim();
        int firstDot = trimmed.indexOf('.');
        int secondDot = firstDot > 0 ? trimmed.indexOf('.', firstDot + 1) : -1;
        if (firstDot <= 0 || secondDot <= firstDot + 1 || secondDot == trimmed.length() - 1
                || trimmed.indexOf('.', secondDot + 1) >= 0) {
            throw tampered("Address verification token structure is invalid");
        }

        String headerB64 = trimmed.substring(0, firstDot);
        String payloadB64 = trimmed.substring(firstDot + 1, secondDot);
        String sigB64 = trimmed.substring(secondDot + 1);
        String signingInput = trimmed.substring(0, secondDot);

        byte[] providedSig;
        try {
            providedSig = B64_DECODER.decode(sigB64);
        } catch (IllegalArgumentException ex) {
            throw tampered("Address verification token signature encoding is invalid");
        }

        TokenHeader header;
        TokenPayload payload;
        try {
            header = objectMapper.readValue(B64_DECODER.decode(headerB64), TokenHeader.class);
            payload = objectMapper.readValue(B64_DECODER.decode(payloadB64), TokenPayload.class);
        } catch (Exception ex) {
            throw tampered("Address verification token payload could not be decoded");
        }

        if (header == null || !ALG_HS256.equals(header.alg()) || !TYP_AVT.equals(header.typ())) {
            throw tampered("Address verification token header algorithm/type unsupported");
        }
        if (header.kid() == null || header.kid().isBlank()) {
            throw tampered("Address verification token key identifier (kid) is missing");
        }

        String keyForKid = resolveSecretForKid(header.kid().trim());
        byte[] expectedSig = hmacSha256(keyForKid, signingInput);
        if (!MessageDigest.isEqual(expectedSig, providedSig)) {
            throw tampered("Address verification token signature check failed");
        }

        // Validate actor, purpose, provider, placeId, catalogVersion, and fingerprint BEFORE expiry
        // so tampered tokens never masquerade as harmlessly expired in SHADOW mode.
        if (expectedActorId == null || payload.sub() == null) {
            throw tampered("Address verification token subject is missing");
        }
        UUID tokenSub;
        try {
            tokenSub = UUID.fromString(payload.sub());
        } catch (IllegalArgumentException ex) {
            throw tampered("Address verification token subject format is invalid");
        }
        if (!tokenSub.equals(expectedActorId)) {
            throw tampered("Address verification token belongs to a different user");
        }

        String normExpectedPurpose = validateAllowedPurpose(expectedPurpose);
        if (payload.purpose() == null || !ALLOWED_PURPOSES.contains(payload.purpose())
                || !normExpectedPurpose.equals(payload.purpose())) {
            throw tampered("Address verification token purpose does not match target workflow");
        }

        if (payload.jti() == null || payload.jti().isBlank()) {
            throw tampered("Address verification token jti claim is missing");
        }
        if (expectedProvider == null || payload.provider() == null
                || !expectedProvider.trim().equalsIgnoreCase(payload.provider().trim())) {
            throw tampered("Address verification token provider mismatch");
        }
        if (expectedPlaceId == null || payload.placeId() == null
                || !expectedPlaceId.trim().equals(payload.placeId().trim())) {
            throw tampered("Address verification token placeId mismatch");
        }
        if (expectedCatalogVersion == null || payload.catalogVersion() == null
                || !expectedCatalogVersion.trim().equals(payload.catalogVersion().trim())) {
            throw tampered("Address verification token catalog version is stale or mismatched");
        }
        if (expectedFingerprint == null || payload.fingerprint() == null
                || !MessageDigest.isEqual(
                        expectedFingerprint.getBytes(StandardCharsets.UTF_8),
                        payload.fingerprint().getBytes(StandardCharsets.UTF_8))) {
            throw tampered("Address verification token canonical destination fingerprint mismatch");
        }

        long now = clock.instant().getEpochSecond();
        long skew = Math.max(0L, properties.getAllowedClockSkewSeconds());
        if (payload.iat() <= 0 || payload.exp() < payload.iat()) {
            throw tampered("Address verification token timestamps are invalid");
        }
        if (payload.iat() > now + skew) {
            throw tampered("Address verification token issued-at timestamp is outside clock skew");
        }
        if (payload.exp() <= now - skew) {
            throw new ExpiredTokenException("Address verification token has expired");
        }

        return new VerifiedTokenClaims(
                tokenSub,
                payload.purpose(),
                payload.provider(),
                payload.placeId(),
                payload.fingerprint(),
                payload.catalogVersion(),
                Instant.ofEpochSecond(payload.iat()),
                Instant.ofEpochSecond(payload.exp()),
                payload.jti(),
                header.kid().trim()
        );
    }

    public static String normalizePurposeOrDefault(String purpose) {
        if (purpose == null || purpose.isBlank()) {
            return PURPOSE_USER_ADDRESS;
        }
        return validateAllowedPurpose(purpose);
    }

    public static String validateAllowedPurpose(String purpose) {
        if (purpose == null || purpose.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Verification purpose is required");
        }
        String norm = purpose.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_PURPOSES.contains(norm)) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    "Unsupported address verification purpose: " + norm
            );
        }
        return norm;
    }

    private String resolveActiveKid() {
        String raw = properties.getHmacKeyId();
        return (raw != null && !raw.isBlank()) ? raw.strip() : "v1";
    }

    private String resolveSecretForKid(String tokenKid) {
        String activeKid = resolveActiveKid();
        if (activeKid.equals(tokenKid)) {
            return normalizedSecret(properties.getHmacSecret());
        }
        String prevKid = properties.getHmacPreviousKeyId() != null ? properties.getHmacPreviousKeyId().strip() : "";
        String prevSecret = normalizedSecret(properties.getHmacPreviousSecret());
        if (!prevKid.isEmpty() && prevKid.equals(tokenKid) && hasValidSecret(prevSecret)) {
            return prevSecret;
        }
        throw tampered("Address verification token key identifier (kid) is unknown or retired");
    }

    private static byte[] hmacSha256(String secret, String input) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec keySpec = new SecretKeySpec(normalizedSecret(secret).getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(keySpec);
            return mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException | InvalidKeyException ex) {
            throw new IllegalStateException("HMAC-SHA256 unavailable or invalid secret key", ex);
        }
    }

    static boolean hasValidSecret(String secret) {
        String norm = normalizedSecret(secret);
        return norm.getBytes(StandardCharsets.UTF_8).length >= MIN_SECRET_LENGTH_BYTES;
    }

    private static String normalizedSecret(String secret) {
        return secret != null ? secret.strip() : "";
    }

    private static String requireNonBlank(String value, String fieldName) {
        if (value == null || value.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, fieldName + " is required for token signing");
        }
        return value.trim();
    }

    private static BusinessException tampered(String message) {
        return new BusinessException(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, message);
    }

    public static final class ExpiredTokenException extends BusinessException {
        public ExpiredTokenException(String message) {
            super(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, message);
        }
    }

    public record IssuedVerificationToken(String token, Instant expiresAt, String jti) {
    }

    public record VerifiedTokenClaims(
            UUID sub,
            String purpose,
            String provider,
            String placeId,
            String fingerprint,
            String catalogVersion,
            Instant issuedAt,
            Instant expiresAt,
            String jti,
            String kid
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TokenHeader(String alg, String typ, String kid) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TokenPayload(
            String sub,
            String purpose,
            String provider,
            String placeId,
            String fingerprint,
            String catalogVersion,
            long iat,
            long exp,
            String jti
    ) {
    }
}
