package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Shared HTTP client helper for Chat peer adapters enforcing consistent timeouts,
 * ApiResponse unwrapping, and fail-closed field parsing without duplicating boilerplate.
 */
final class ChatRestClientFactory {

    private static final int MIN_TIMEOUT_MS = 100;

    private ChatRestClientFactory() {
    }

    static RestClient buildRestClient(String baseUrl, int connectTimeoutMs, int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.max(MIN_TIMEOUT_MS, connectTimeoutMs)));
        requestFactory.setReadTimeout(Duration.ofMillis(Math.max(MIN_TIMEOUT_MS, readTimeoutMs)));
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    static RestClient buildRestClient(RestClient.Builder builder, String baseUrl, int connectTimeoutMs, int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.max(MIN_TIMEOUT_MS, connectTimeoutMs)));
        requestFactory.setReadTimeout(Duration.ofMillis(Math.max(MIN_TIMEOUT_MS, readTimeoutMs)));
        return builder.clone()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    static JsonNode unwrapDataNode(JsonNode body, String downstreamName) {
        if (body == null || body.isNull()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Phản hồi rỗng từ dịch vụ " + downstreamName);
        }
        if (body.has("success") && !body.get("success").asBoolean(false)) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Dịch vụ " + downstreamName + " trả về trạng thái không hợp lệ");
        }
        if (body.has("data")) {
            JsonNode data = body.get("data");
            if (data == null || data.isNull()) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Thiếu dữ liệu phản hồi từ dịch vụ " + downstreamName);
            }
            return data;
        }
        return body;
    }

    static String readText(JsonNode node, String... fieldNames) {
        for (String field : fieldNames) {
            JsonNode candidate = node.get(field);
            if (candidate != null && !candidate.isNull()) {
                String text = candidate.asText("").trim();
                if (!text.isEmpty()) {
                    return text;
                }
            }
        }
        return null;
    }

    static UUID parseOptionalUuid(JsonNode node, String... fieldNames) {
        String raw = readText(node, fieldNames);
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Định danh UUID từ dịch vụ liên kết không hợp lệ");
        }
    }

    static UUID parseRequiredUuid(JsonNode node, String downstreamName, String... fieldNames) {
        UUID parsed = parseOptionalUuid(node, fieldNames);
        if (parsed == null) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Thiếu định danh UUID bắt buộc từ dịch vụ " + downstreamName);
        }
        return parsed;
    }

    static BigDecimal readDecimal(JsonNode node, String... fieldNames) {
        for (String field : fieldNames) {
            JsonNode candidate = node.get(field);
            if (candidate != null && !candidate.isNull()) {
                if (candidate.isNumber()) {
                    return candidate.decimalValue();
                }
                String text = candidate.asText("").trim();
                if (!text.isEmpty()) {
                    try {
                        return new BigDecimal(text);
                    } catch (NumberFormatException ex) {
                        throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                                "Giá trị số từ dịch vụ liên kết không hợp lệ");
                    }
                }
            }
        }
        return null;
    }

    static Instant readInstant(JsonNode node, String... fieldNames) {
        for (String field : fieldNames) {
            JsonNode candidate = node.get(field);
            if (candidate != null && !candidate.isNull()) {
                String text = candidate.asText("").trim();
                if (!text.isEmpty()) {
                    try {
                        return Instant.parse(text);
                    } catch (Exception ex) {
                        return null;
                    }
                }
            }
        }
        return null;
    }
}
