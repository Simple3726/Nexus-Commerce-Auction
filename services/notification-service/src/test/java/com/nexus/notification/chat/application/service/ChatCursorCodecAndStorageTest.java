package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.service.ChatAttachmentSecurityHelper.StagedAttachmentClaims;
import com.nexus.notification.chat.application.service.ChatAttachmentSecurityHelper.ValidatedUploadFile;
import com.nexus.notification.chat.application.util.ChatCursorCodec;
import com.nexus.notification.chat.application.util.ChatCursorCodec.DecodedCursor;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import com.nexus.notification.chat.infrastructure.storage.ChatStorageConfig;
import com.nexus.notification.chat.infrastructure.storage.ChatStorageProperties;
import com.nexus.notification.chat.infrastructure.storage.S3ChatAttachmentStorageAdapter;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ChatCursorCodecAndStorageTest {

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @Test
    void cursorCodec_roundTripsMicrosecondPrecisionAndRejectsMalformed() {
        Instant ts = Instant.parse("2026-11-18T01:02:03.123456789Z");
        UUID msgId = UUID.randomUUID();

        String encoded = ChatCursorCodec.encode(ts, msgId);
        DecodedCursor decoded = ChatCursorCodec.decode(encoded);

        assertThat(decoded.createdAt()).isEqualTo(Instant.parse("2026-11-18T01:02:03.123456Z"));
        assertThat(decoded.messageId()).isEqualTo(msgId);

        assertThatThrownBy(() -> ChatCursorCodec.decode("not-valid-base64!!!"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_CURSOR);

        assertThatThrownBy(() -> ChatCursorCodec.decode("aW52YWxpZC1ub3BpcGU"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_CURSOR);
    }

    @Test
    void attachmentSecurityHelper_detectsMagicBytesRejectsSpoofsAndVerifiesBoundTokens() {
        Instant fixedNow = Instant.parse("2026-11-18T01:00:00Z");
        Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);
        ChatAttachmentSecurityHelper helper = new ChatAttachmentSecurityHelper(
                "test-signing-secret-xyz-123", 300, objectMapper, fixedClock);

        UUID convId = UUID.randomUUID();
        UUID uploaderId = UUID.randomUUID();
        UUID otherUser = UUID.randomUUID();
        UUID otherConv = UUID.randomUUID();

        byte[] validJpeg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10};
        byte[] validPng = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00};
        byte[] validWebp = new byte[]{'R', 'I', 'F', 'F', 0x24, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '};

        ValidatedUploadFile jpg = helper.validateUploadBytes(convId, "../../evil/photo.jpg", "image/jpeg", validJpeg);
        assertThat(jpg.contentType()).isEqualTo("image/jpeg");
        assertThat(jpg.objectKey()).matches("^chat/" + convId + "/2026/11/[0-9a-f-]+\\.jpg$");
        assertThat(jpg.fileName()).isEqualTo("photo.jpg");

        ValidatedUploadFile png = helper.validateUploadBytes(convId, "proof.png", "image/png", validPng);
        assertThat(png.contentType()).isEqualTo("image/png");
        assertThat(png.objectKey()).endsWith(".png");

        ValidatedUploadFile webp = helper.validateUploadBytes(convId, "box.webp", "image/webp", validWebp);
        assertThat(webp.contentType()).isEqualTo("image/webp");
        assertThat(webp.objectKey()).endsWith(".webp");

        // Spoofed HTML disguised as .jpg -> rejected
        assertThatThrownBy(() -> helper.validateUploadBytes(
                convId, "fake.jpg", "image/jpeg", "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);

        // Declared Content-Type mismatch -> rejected
        assertThatThrownBy(() -> helper.validateUploadBytes(convId, "a.png", "image/png", validJpeg))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);

        // Oversized (> 10 MB) -> rejected
        byte[] tooBig = new byte[(int) ChatMessageAttachment.MAX_FILE_SIZE_BYTES + 1];
        tooBig[0] = (byte) 0xFF;
        tooBig[1] = (byte) 0xD8;
        tooBig[2] = (byte) 0xFF;
        assertThatThrownBy(() -> helper.validateUploadBytes(convId, "huge.jpg", "image/jpeg", tooBig))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);

        String token = helper.issueUploadToken(convId, uploaderId, jpg);
        StagedAttachmentClaims verified = helper.verifyUploadToken(token, uploaderId, convId, true);
        assertThat(verified.mediaId()).isEqualTo(jpg.objectKey());
        assertThat(verified.fileSizeBytes()).isEqualTo(validJpeg.length);

        // Tampered token -> 400 CHAT_INVALID_ATTACHMENT
        String tampered = token.substring(0, token.length() - 2) + "XX";
        assertThatThrownBy(() -> helper.verifyUploadToken(tampered, uploaderId, convId, true))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);

        // Cross-user token theft -> 403 CHAT_FORBIDDEN
        assertThatThrownBy(() -> helper.verifyUploadToken(token, otherUser, convId, true))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Cross-conversation token reuse -> 403 CHAT_FORBIDDEN
        assertThatThrownBy(() -> helper.verifyUploadToken(token, uploaderId, otherConv, true))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Expired token rejected when enforceExpiration=true
        ChatAttachmentSecurityHelper expiredClockHelper = new ChatAttachmentSecurityHelper(
                "test-signing-secret-xyz-123", 300, objectMapper, Clock.fixed(fixedNow.plusSeconds(301), ZoneOffset.UTC));
        assertThatThrownBy(() -> expiredClockHelper.verifyUploadToken(token, uploaderId, convId, true))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);
    }

    @Test
    void storageConfigAndKeyValidation_blockPublicProductBucketAndPathTraversal() {
        ChatStorageProperties badBucketProps = new ChatStorageProperties(
                ChatStorageProperties.FORBIDDEN_PUBLIC_PRODUCT_BUCKET, "ap-southeast-1", null, null, null, true, false,
                "strong-secret", 1800);
        ChatStorageConfig badConfig = new ChatStorageConfig(badBucketProps, new MockEnvironment());
        assertThatThrownBy(badConfig::validateConfiguration)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("nexus-product-images");

        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        ChatStorageProperties prodDefaultSecret = new ChatStorageProperties(
                "nexus-chat-attachments", "ap-southeast-1", null, null, null, true, false,
                ChatStorageProperties.DEFAULT_LOCAL_SIGNING_SECRET, 1800);
        ChatStorageConfig prodBadSecretConfig = new ChatStorageConfig(prodDefaultSecret, prodEnv);
        assertThatThrownBy(prodBadSecretConfig::validateConfiguration)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("signing-secret");

        MockEnvironment stagingEnv = new MockEnvironment();
        stagingEnv.setActiveProfiles("staging");
        ChatStorageConfig stagingBlankSecretConfig = new ChatStorageConfig(
                new ChatStorageProperties("nexus-chat-attachments", "ap-southeast-1", null, null, null, true, false, "   ", 1800),
                stagingEnv);
        assertThatThrownBy(stagingBlankSecretConfig::validateConfiguration)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("signing-secret");

        assertThatThrownBy(() -> new ChatAttachmentSecurityHelper("  ", 300, objectMapper, Clock.systemUTC()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("signing secret");

        assertThatThrownBy(() -> S3ChatAttachmentStorageAdapter.validateSafeKey("chat/../../etc/passwd"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);
    }
}
