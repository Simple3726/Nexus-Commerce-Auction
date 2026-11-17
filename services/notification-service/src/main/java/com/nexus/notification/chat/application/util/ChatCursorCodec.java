package com.nexus.notification.chat.application.util;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.UUID;

/**
 * URL-safe Base64 keyset cursor codec encoding (createdAt_micros | messageId).
 * Fails closed with CHAT_INVALID_CURSOR (400) on any malformed token.
 */
public final class ChatCursorCodec {

    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

    private ChatCursorCodec() {
    }

    public static String encode(Instant createdAt, UUID messageId) {
        if (createdAt == null || messageId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_CURSOR);
        }
        String raw = createdAt.truncatedTo(ChronoUnit.MICROS).toString() + "|" + messageId;
        return ENCODER.encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    public static DecodedCursor decode(String cursorToken) {
        if (cursorToken == null || cursorToken.isBlank() || cursorToken.length() > 256) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_CURSOR);
        }
        try {
            byte[] decodedBytes = DECODER.decode(cursorToken.trim());
            String raw = new String(decodedBytes, StandardCharsets.UTF_8);
            int separatorIdx = raw.indexOf('|');
            if (separatorIdx <= 0 || separatorIdx >= raw.length() - 1 || raw.indexOf('|', separatorIdx + 1) >= 0) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_CURSOR);
            }
            Instant createdAt = Instant.parse(raw.substring(0, separatorIdx)).truncatedTo(ChronoUnit.MICROS);
            UUID messageId = UUID.fromString(raw.substring(separatorIdx + 1));
            return new DecodedCursor(createdAt, messageId);
        } catch (BusinessException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_CURSOR);
        }
    }

    public record DecodedCursor(Instant createdAt, UUID messageId) {
    }
}
