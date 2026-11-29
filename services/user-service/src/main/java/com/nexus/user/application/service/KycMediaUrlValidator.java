package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.Locale;
import java.util.Set;

/**
 * Validates KYC / store document URLs before persisting them into the database.
 * Rejects temporary browser/local URLs (blob:, data:, file:, localhost/loopback)
 * and enforces the configured Object Storage (MinIO/S3) public base URL when present.
 */
@Component
public class KycMediaUrlValidator {

    private static final Set<String> FORBIDDEN_HOSTS = Set.of(
            "localhost",
            "127.0.0.1",
            "0.0.0.0",
            "::1",
            "[::1]"
    );

    private final String allowedPublicBaseUrl;
    private final boolean allowLocalStorage;

    @Autowired
    public KycMediaUrlValidator(
            @Value("${nexus.storage.public-base-url:}") String allowedPublicBaseUrl,
            @Value("${nexus.storage.allow-local-url:false}") boolean allowLocalStorage) {
        this.allowedPublicBaseUrl = normalizeBaseUrl(allowedPublicBaseUrl);
        this.allowLocalStorage = allowLocalStorage;
    }

    public KycMediaUrlValidator(String allowedPublicBaseUrl) {
        this(allowedPublicBaseUrl, false);
    }

    public String validateOptional(String rawUrl, String fieldName) {
        return validateOptional(rawUrl, fieldName, this.allowedPublicBaseUrl, this.allowLocalStorage);
    }

    public static String validateOptional(String rawUrl, String fieldName, String configuredBaseUrl) {
        return validateOptional(rawUrl, fieldName, configuredBaseUrl, false);
    }

    public static String validateOptional(
            String rawUrl,
            String fieldName,
            String configuredBaseUrl,
            boolean allowLocalStorage) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return null;
        }
        String trimmed = rawUrl.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);

        if (lower.startsWith("blob:")
                || lower.startsWith("data:")
                || lower.startsWith("file:")
                || lower.startsWith("javascript:")) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    fieldName + " không hợp lệ: không chấp nhận URL tạm cục bộ (blob:/data:). Vui lòng tải ảnh lên hệ thống lưu trữ."
            );
        }

        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    fieldName + " không đúng định dạng URL hợp lệ."
            );
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.ROOT) : "";

        if ((!"http".equals(scheme) && !"https".equals(scheme)) || host.isBlank()) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    fieldName + " phải là URL http/https hợp lệ từ hệ thống lưu trữ."
            );
        }

        String normalizedBase = normalizeBaseUrl(configuredBaseUrl);
        boolean isLocalHost = FORBIDDEN_HOSTS.contains(host)
                || host.endsWith(".local")
                || host.endsWith(".localhost");
        if (isLocalHost && !(allowLocalStorage && normalizedBase.isEmpty())) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    fieldName + " không hợp lệ: không chấp nhận URL localhost/cục bộ. Vui lòng tải ảnh lên Object Storage (MinIO/S3)."
            );
        }

        if (!normalizedBase.isEmpty() && !lower.startsWith(normalizedBase.toLowerCase(Locale.ROOT) + "/")) {
            throw new BusinessException(
                    UserErrorCode.USR_VALIDATION_FAILED,
                    fieldName + " phải là URL ảnh hợp lệ từ Object Storage của hệ thống."
            );
        }

        return trimmed;
    }

    private static String normalizeBaseUrl(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return "";
        }
        String trimmed = baseUrl.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }
}
