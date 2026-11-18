package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Validates raw uploaded image magic bytes/size/name and issues/verifies
 * HMAC-SHA256 staged upload tokens bound to (conversationId, uploaderId, objectKey, metadata).
 */
@Component
public class ChatAttachmentSecurityHelper {

    private static final String HMAC_ALG = "HmacSHA256";
    private static final DateTimeFormatter YEAR_MONTH_UTC = DateTimeFormatter.ofPattern("yyyy/MM")
            .withZone(ZoneOffset.UTC);
    private static final Base64.Encoder B64_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_DECODER = Base64.getUrlDecoder();

    private final byte[] signingKeyBytes;
    private final long uploadTokenTtlSeconds;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    @Autowired
    public ChatAttachmentSecurityHelper(
            @Value("${nexus.chat.storage.signing-secret:nexus-local-chat-attachment-signing-secret}") String signingSecret,
            @Value("${nexus.chat.storage.upload-token-ttl-seconds:1800}") long uploadTokenTtlSeconds,
            ObjectMapper objectMapper
    ) {
        this(signingSecret, uploadTokenTtlSeconds, objectMapper, Clock.systemUTC());
    }

    public ChatAttachmentSecurityHelper(
            String signingSecret,
            long uploadTokenTtlSeconds,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        if (signingSecret == null || signingSecret.isBlank()) {
            throw new IllegalStateException("Attachment signing secret must not be blank");
        }
        this.signingKeyBytes = signingSecret.trim().getBytes(StandardCharsets.UTF_8);
        this.uploadTokenTtlSeconds = Math.max(30L, uploadTokenTtlSeconds);
        this.objectMapper = objectMapper;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public ValidatedUploadFile validateUploadBytes(
            UUID conversationId,
            String originalFilename,
            String declaredContentType,
            byte[] bytes
    ) {
        if (conversationId == null || bytes == null || bytes.length == 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Tệp ảnh đính kèm không được rỗng");
        }
        if (bytes.length > ChatMessageAttachment.MAX_FILE_SIZE_BYTES) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Kích thước mỗi ảnh đính kèm không được vượt quá 10 MB");
        }

        DetectedImageFormat detected = detectMagicBytes(bytes);
        validateDeclaredContentTypeConsistency(declaredContentType, detected.contentType());

        String safeFileName = sanitizeFileName(originalFilename, detected.extension());
        String dateSegment = YEAR_MONTH_UTC.format(clock.instant());
        String objectKey = "chat/" + conversationId + "/" + dateSegment + "/" + UUID.randomUUID() + "." + detected.extension();

        return new ValidatedUploadFile(objectKey, safeFileName, detected.contentType(), bytes.length, bytes);
    }

    public String issueUploadToken(
            UUID conversationId,
            UUID uploaderId,
            ValidatedUploadFile validatedFile
    ) {
        Instant now = clock.instant();
        Instant expiresAt = now.plusSeconds(uploadTokenTtlSeconds);
        StagedAttachmentClaims claims = new StagedAttachmentClaims(
                1,
                validatedFile.objectKey(),
                conversationId,
                uploaderId,
                validatedFile.contentType(),
                validatedFile.sizeBytes(),
                validatedFile.fileName(),
                now.getEpochSecond(),
                expiresAt.getEpochSecond()
        );
        try {
            byte[] payloadJson = objectMapper.writeValueAsBytes(claims);
            String payloadB64 = B64_ENCODER.encodeToString(payloadJson);
            String signatureB64 = B64_ENCODER.encodeToString(sign(payloadB64));
            return payloadB64 + "." + signatureB64;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign staged attachment token", ex);
        }
    }

    public StagedAttachmentClaims verifyUploadToken(
            String token,
            UUID expectedCallerId,
            UUID expectedConversationId,
            boolean enforceExpiration
    ) {
        if (token == null || token.isBlank() || token.length() > 2048) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "attachmentToken không hợp lệ");
        }
        String trimmed = token.trim();
        int dotIdx = trimmed.indexOf('.');
        if (dotIdx <= 0 || dotIdx >= trimmed.length() - 1 || trimmed.indexOf('.', dotIdx + 1) >= 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "attachmentToken sai định dạng");
        }
        String payloadB64 = trimmed.substring(0, dotIdx);
        String sigB64 = trimmed.substring(dotIdx + 1);

        byte[] providedSig;
        byte[] payloadBytes;
        try {
            providedSig = B64_DECODER.decode(sigB64);
            payloadBytes = B64_DECODER.decode(payloadB64);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "attachmentToken không hợp lệ");
        }

        byte[] expectedSig = sign(payloadB64);
        if (!MessageDigest.isEqual(providedSig, expectedSig)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Chữ ký attachmentToken không hợp lệ");
        }

        StagedAttachmentClaims claims;
        try {
            claims = objectMapper.readValue(payloadBytes, StagedAttachmentClaims.class);
        } catch (Exception ex) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "attachmentToken bị hỏng");
        }

        if (claims == null || claims.version() != 1
                || claims.conversationId() == null || claims.uploaderId() == null
                || claims.mediaId() == null || claims.mediaId().isBlank()
                || claims.contentType() == null
                || !ChatMessageAttachment.ALLOWED_CONTENT_TYPES.contains(claims.contentType())
                || claims.fileSizeBytes() <= 0
                || claims.fileSizeBytes() > ChatMessageAttachment.MAX_FILE_SIZE_BYTES) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Thông tin attachmentToken không hợp lệ");
        }

        if (!expectedCallerId.equals(claims.uploaderId()) || !expectedConversationId.equals(claims.conversationId())) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN,
                    "Bạn không có quyền sử dụng tệp đính kèm của người dùng hoặc cuộc hội thoại khác");
        }

        if (!claims.mediaId().startsWith("chat/" + expectedConversationId + "/")) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN,
                    "Tệp đính kèm không thuộc cuộc hội thoại này");
        }

        if (enforceExpiration && clock.instant().getEpochSecond() > claims.expiresAtEpochSeconds()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Phiên tải tệp đính kèm đã hết hạn, vui lòng tải lại ảnh");
        }

        return claims;
    }

    private byte[] sign(String payloadB64) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(signingKeyBytes, HMAC_ALG));
            return mac.doFinal(payloadB64.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HMAC-SHA256 initialization failed", ex);
        }
    }

    private static DetectedImageFormat detectMagicBytes(byte[] b) {
        // JPEG: FF D8 FF
        if (b.length >= 3
                && (b[0] & 0xFF) == 0xFF
                && (b[1] & 0xFF) == 0xD8
                && (b[2] & 0xFF) == 0xFF) {
            return new DetectedImageFormat("image/jpeg", "jpg");
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (b.length >= 8
                && (b[0] & 0xFF) == 0x89
                && b[1] == 0x50
                && b[2] == 0x4E
                && b[3] == 0x47
                && b[4] == 0x0D
                && b[5] == 0x0A
                && b[6] == 0x1A
                && b[7] == 0x0A) {
            return new DetectedImageFormat("image/png", "png");
        }
        // WEBP: "RIFF" + 4-byte size + "WEBP"
        if (b.length >= 12
                && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return new DetectedImageFormat("image/webp", "webp");
        }
        throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                "Nội dung tệp không phải ảnh JPEG, PNG hoặc WEBP hợp lệ");
    }

    private static void validateDeclaredContentTypeConsistency(String declaredContentType, String detectedMime) {
        if (declaredContentType == null || declaredContentType.isBlank()) {
            return;
        }
        String normalized = declaredContentType.trim().toLowerCase(Locale.ROOT);
        if ("image/jpg".equals(normalized)) {
            normalized = "image/jpeg";
        }
        if ("application/octet-stream".equals(normalized)) {
            return;
        }
        if (!normalized.equals(detectedMime)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Định dạng Content-Type khai báo (" + declaredContentType + ") không khớp nội dung ảnh thực tế");
        }
    }

    public static String sanitizeFileName(String rawName, String expectedExt) {
        if (rawName == null || rawName.isBlank()) {
            return "attachment." + expectedExt;
        }
        String stripped = rawName.replace('\\', '/');
        int lastSlash = stripped.lastIndexOf('/');
        String base = lastSlash >= 0 ? stripped.substring(lastSlash + 1) : stripped;
        String safe = base.replaceAll("[^A-Za-z0-9._ -]", "_").trim();
        if (safe.isBlank() || ".".equals(safe) || "..".equals(safe)) {
            return "attachment." + expectedExt;
        }
        if (safe.length() > 255) {
            safe = safe.substring(0, 255);
        }
        return safe;
    }

    private record DetectedImageFormat(String contentType, String extension) {
    }

    public record ValidatedUploadFile(
            String objectKey,
            String fileName,
            String contentType,
            long sizeBytes,
            byte[] bytes
    ) {
    }

    public record StagedAttachmentClaims(
            int version,
            String mediaId,
            UUID conversationId,
            UUID uploaderId,
            String contentType,
            long fileSizeBytes,
            String fileName,
            long issuedAtEpochSeconds,
            long expiresAtEpochSeconds
    ) {
    }
}
