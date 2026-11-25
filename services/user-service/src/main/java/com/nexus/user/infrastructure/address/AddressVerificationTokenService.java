package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.GeoBoundingBox;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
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
 * Issues and verifies backend-only HMAC-SHA256 evidence tokens:
 * - {@code AVT}: strict premise verification tokens bound to authoritative placeId & full fingerprint
 * - {@code PCT}: single-use Pin Confirmation Challenge Tokens bound to actor, purpose, admin area,
 *                text-only fingerprint, anchor coordinates, allowed drift radius, and optional viewport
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
    private static final String TYP_PCT = "PCT";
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
        String activeSecret = requireSigningSecret();
        long ttl = requirePositiveTtl(properties.getEvidenceTtlSeconds(), "Address verification token TTL");
        UUID validatedActor = requireActorId(actorId);

        String normalizedPurpose = validateAllowedPurpose(purpose);
        String normProvider = requireNonBlank(provider, "provider").toUpperCase(Locale.ROOT);
        String normPlaceId = requireNonBlank(placeId, "placeId");
        String normFingerprint = requireNonBlank(fingerprint, "fingerprint");
        String normCatalog = requireNonBlank(catalogVersion, "catalogVersion");

        long iat = clock.instant().getEpochSecond();
        long exp = iat + ttl;
        String jti = UUID.randomUUID().toString();

        TokenPayload payload = new TokenPayload(
                validatedActor.toString(),
                normalizedPurpose,
                normProvider,
                normPlaceId,
                normFingerprint,
                normCatalog,
                iat,
                exp,
                jti
        );
        String signed = signStructuredToken(activeSecret, TYP_AVT, payload);
        return new IssuedVerificationToken(signed, Instant.ofEpochSecond(exp), jti);
    }

    public IssuedVerificationToken mintPinChallengeToken(
            UUID actorId,
            String purpose,
            String provider,
            String referenceId,
            String textFingerprint,
            String provinceCode,
            String wardCode,
            BigDecimal anchorLat,
            BigDecimal anchorLng,
            int maxRadiusMeters,
            GeoBoundingBox viewport,
            String catalogVersion
    ) {
        String activeSecret = requireSigningSecret();
        long ttl = requirePositiveTtl(properties.getPinConfirmationTtlSeconds(), "Pin confirmation challenge TTL");
        UUID validatedActor = requireActorId(actorId);
        if (anchorLat == null || anchorLng == null || maxRadiusMeters <= 0) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Valid anchor coordinates and max radius required for PCT");
        }

        String normalizedPurpose = validateAllowedPurpose(purpose);
        String normProvider = requireNonBlank(provider, "provider").toUpperCase(Locale.ROOT);
        String normRefId = requireNonBlank(referenceId, "referenceId");
        String normTextFp = requireNonBlank(textFingerprint, "textFingerprint");
        String normProvCode = requireNonBlank(provinceCode, "provinceCode").toUpperCase(Locale.ROOT);
        String normWardCode = requireNonBlank(wardCode, "wardCode").toUpperCase(Locale.ROOT);
        String normCatalog = requireNonBlank(catalogVersion, "catalogVersion");

        long iat = clock.instant().getEpochSecond();
        long exp = iat + ttl;
        String jti = UUID.randomUUID().toString();

        boolean hasBox = viewport != null && viewport.isValid();
        PinChallengePayload payload = new PinChallengePayload(
                validatedActor.toString(),
                normalizedPurpose,
                normProvider,
                normRefId,
                normTextFp,
                normProvCode,
                normWardCode,
                anchorLat.setScale(7, RoundingMode.HALF_UP),
                anchorLng.setScale(7, RoundingMode.HALF_UP),
                maxRadiusMeters,
                hasBox ? viewport.southLat().setScale(7, RoundingMode.HALF_UP) : null,
                hasBox ? viewport.westLng().setScale(7, RoundingMode.HALF_UP) : null,
                hasBox ? viewport.northLat().setScale(7, RoundingMode.HALF_UP) : null,
                hasBox ? viewport.eastLng().setScale(7, RoundingMode.HALF_UP) : null,
                normCatalog,
                iat,
                exp,
                jti
        );
        String signed = signStructuredToken(activeSecret, TYP_PCT, payload);
        return new IssuedVerificationToken(signed, Instant.ofEpochSecond(exp), jti);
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
        DecodedToken<TokenPayload> decoded = decodeAndVerifySignature(rawToken, TYP_AVT, TokenPayload.class);
        TokenPayload payload = decoded.payload();

        UUID tokenSub = verifyActorAndPurpose(payload.sub(), payload.purpose(), payload.jti(), expectedActorId, expectedPurpose);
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

        verifyTimestamps(payload.iat(), payload.exp(), "Address verification token");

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
                decoded.kid()
        );
    }

    public VerifiedPinChallengeClaims verifyPinChallengeToken(
            String rawToken,
            UUID expectedActorId,
            String expectedPurpose,
            String expectedProvinceCode,
            String expectedWardCode,
            String expectedTextFingerprint,
            String expectedCatalogVersion
    ) {
        DecodedToken<PinChallengePayload> decoded = decodeAndVerifySignature(rawToken, TYP_PCT, PinChallengePayload.class);
        PinChallengePayload payload = decoded.payload();

        UUID tokenSub = verifyActorAndPurpose(payload.sub(), payload.purpose(), payload.jti(), expectedActorId, expectedPurpose);
        if (expectedProvinceCode == null || payload.provinceCode() == null
                || !expectedProvinceCode.trim().equalsIgnoreCase(payload.provinceCode().trim())) {
            throw tampered("Pin confirmation challenge province mismatch");
        }
        if (expectedWardCode == null || payload.wardCode() == null
                || !expectedWardCode.trim().equalsIgnoreCase(payload.wardCode().trim())) {
            throw tampered("Pin confirmation challenge ward mismatch");
        }
        if (expectedCatalogVersion == null || payload.catalogVersion() == null
                || !expectedCatalogVersion.trim().equals(payload.catalogVersion().trim())) {
            throw tampered("Pin confirmation challenge catalog version is stale or mismatched");
        }
        if (expectedTextFingerprint == null || payload.textFingerprint() == null
                || !MessageDigest.isEqual(
                        expectedTextFingerprint.getBytes(StandardCharsets.UTF_8),
                        payload.textFingerprint().getBytes(StandardCharsets.UTF_8))) {
            throw tampered("Address text was modified after pin challenge creation");
        }
        if (payload.anchorLat() == null || payload.anchorLng() == null || payload.maxRadiusMeters() <= 0) {
            throw tampered("Pin confirmation challenge bounds are invalid");
        }

        verifyTimestamps(payload.iat(), payload.exp(), "Pin confirmation challenge");

        GeoBoundingBox viewport = null;
        if (payload.southLat() != null && payload.westLng() != null
                && payload.northLat() != null && payload.eastLng() != null) {
            GeoBoundingBox parsedBox = new GeoBoundingBox(
                    payload.southLat(), payload.westLng(), payload.northLat(), payload.eastLng()
            );
            if (parsedBox.isValid()) {
                viewport = parsedBox;
            }
        }

        return new VerifiedPinChallengeClaims(
                tokenSub,
                payload.purpose(),
                payload.provider(),
                payload.referenceId(),
                payload.textFingerprint(),
                payload.provinceCode(),
                payload.wardCode(),
                payload.anchorLat(),
                payload.anchorLng(),
                payload.maxRadiusMeters(),
                viewport,
                payload.catalogVersion(),
                Instant.ofEpochSecond(payload.iat()),
                Instant.ofEpochSecond(payload.exp()),
                payload.jti(),
                decoded.kid()
        );
    }

    private String requireSigningSecret() {
        String activeSecret = normalizedSecret(properties.getHmacSecret());
        if (!hasValidSecret(activeSecret)) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification signing secret is not configured or below 256-bit minimum"
            );
        }
        return activeSecret;
    }

    private static long requirePositiveTtl(long ttl, String label) {
        if (ttl <= 0) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, label + " must be positive");
        }
        return ttl;
    }

    private static UUID requireActorId(UUID actorId) {
        if (actorId == null) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Authenticated user is required to issue verification token");
        }
        return actorId;
    }

    private String signStructuredToken(String activeSecret, String typ, Object payload) {
        try {
            TokenHeader header = new TokenHeader(ALG_HS256, typ, resolveActiveKid());
            String headerB64 = B64_ENCODER.encodeToString(objectMapper.writeValueAsBytes(header));
            String payloadB64 = B64_ENCODER.encodeToString(objectMapper.writeValueAsBytes(payload));
            String signingInput = headerB64 + "." + payloadB64;
            byte[] signature = hmacSha256(activeSecret, signingInput);
            return signingInput + "." + B64_ENCODER.encodeToString(signature);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign address token (" + typ + ")", ex);
        }
    }

    private <T> DecodedToken<T> decodeAndVerifySignature(String rawToken, String expectedTyp, Class<T> payloadType) {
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
        T payload;
        try {
            header = objectMapper.readValue(B64_DECODER.decode(headerB64), TokenHeader.class);
            payload = objectMapper.readValue(B64_DECODER.decode(payloadB64), payloadType);
        } catch (Exception ex) {
            throw tampered("Address verification token payload could not be decoded");
        }

        if (header == null || !ALG_HS256.equals(header.alg()) || !expectedTyp.equals(header.typ())) {
            throw tampered("Address verification token header algorithm/type mismatch");
        }
        if (header.kid() == null || header.kid().isBlank()) {
            throw tampered("Address verification token key identifier (kid) is missing");
        }

        String keyForKid = resolveSecretForKid(header.kid().trim());
        byte[] expectedSig = hmacSha256(keyForKid, signingInput);
        if (!MessageDigest.isEqual(expectedSig, providedSig)) {
            throw tampered("Address verification token signature check failed");
        }

        return new DecodedToken<>(header.kid().trim(), payload);
    }

    private UUID verifyActorAndPurpose(
            String rawSub,
            String rawPurpose,
            String rawJti,
            UUID expectedActorId,
            String expectedPurpose
    ) {
        if (expectedActorId == null || rawSub == null) {
            throw tampered("Address verification token subject is missing");
        }
        UUID tokenSub;
        try {
            tokenSub = UUID.fromString(rawSub);
        } catch (IllegalArgumentException ex) {
            throw tampered("Address verification token subject format is invalid");
        }
        if (!tokenSub.equals(expectedActorId)) {
            throw tampered("Address verification token belongs to a different user");
        }

        String normExpectedPurpose = validateAllowedPurpose(expectedPurpose);
        if (rawPurpose == null || !ALLOWED_PURPOSES.contains(rawPurpose) || !normExpectedPurpose.equals(rawPurpose)) {
            throw tampered("Address verification token purpose does not match target workflow");
        }
        if (rawJti == null || rawJti.isBlank()) {
            throw tampered("Address verification token jti claim is missing");
        }
        return tokenSub;
    }

    private void verifyTimestamps(long iat, long exp, String label) {
        long now = clock.instant().getEpochSecond();
        long skew = Math.max(0L, properties.getAllowedClockSkewSeconds());
        if (iat <= 0 || exp < iat) {
            throw tampered(label + " timestamps are invalid");
        }
        if (iat > now + skew) {
            throw tampered(label + " issued-at timestamp is outside clock skew");
        }
        if (exp <= now - skew) {
            throw new ExpiredTokenException(label + " has expired");
        }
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

    public record VerifiedPinChallengeClaims(
            UUID sub,
            String purpose,
            String provider,
            String referenceId,
            String textFingerprint,
            String provinceCode,
            String wardCode,
            BigDecimal anchorLat,
            BigDecimal anchorLng,
            int maxRadiusMeters,
            GeoBoundingBox viewport,
            String catalogVersion,
            Instant issuedAt,
            Instant expiresAt,
            String jti,
            String kid
    ) {
    }

    private record DecodedToken<T>(String kid, T payload) {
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

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record PinChallengePayload(
            String sub,
            String purpose,
            String provider,
            String referenceId,
            String textFingerprint,
            String provinceCode,
            String wardCode,
            BigDecimal anchorLat,
            BigDecimal anchorLng,
            int maxRadiusMeters,
            BigDecimal southLat,
            BigDecimal westLng,
            BigDecimal northLat,
            BigDecimal eastLng,
            String catalogVersion,
            long iat,
            long exp,
            String jti
    ) {
    }
}
