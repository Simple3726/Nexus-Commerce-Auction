package com.nexus.user.infrastructure.gateway.vnpay;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Tiện ích mã hóa HMAC-SHA512 và định dạng query parameters chuẩn VNPAY 2.1.0 cho Wallet Top-up.
 */
public final class VnPayCryptoUtils {

    private VnPayCryptoUtils() {
    }

    /**
     * Băm chuỗi dữ liệu bằng thuật toán HMAC-SHA512 với secret key.
     */
    public static String hmacSha512(String key, String data) {
        if (key == null || data == null) {
            return null;
        }
        try {
            Mac hmac512 = Mac.getInstance("HmacSHA512");
            SecretKeySpec secretKey = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512");
            hmac512.init(secretKey);
            byte[] result = hmac512.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(2 * result.length);
            for (byte b : result) {
                sb.append(String.format("%02x", b & 0xff));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to calculate HMAC-SHA512 signature", ex);
        }
    }

    /**
     * Sắp xếp các tham số theo bảng chữ cái và xây dựng chuỗi hash data (bỏ vnp_SecureHash & vnp_SecureHashType).
     */
    public static String buildHashData(Map<String, String> params) {
        if (params == null || params.isEmpty()) {
            return "";
        }
        List<String> fieldNames = new ArrayList<>(params.keySet());
        Collections.sort(fieldNames);
        StringBuilder hashData = new StringBuilder();
        for (String fieldName : fieldNames) {
            String fieldValue = params.get(fieldName);
            if (fieldValue != null && !fieldValue.isEmpty()
                    && !"vnp_SecureHash".equals(fieldName)
                    && !"vnp_SecureHashType".equals(fieldName)) {
                try {
                    hashData.append(fieldName)
                            .append('=')
                            .append(URLEncoder.encode(fieldValue, StandardCharsets.UTF_8.toString()))
                            .append('&');
                } catch (UnsupportedEncodingException e) {
                    hashData.append(fieldName).append('=').append(fieldValue).append('&');
                }
            }
        }
        if (!hashData.isEmpty()) {
            hashData.setLength(hashData.length() - 1);
        }
        return hashData.toString();
    }

    /**
     * Xây dựng query string cho URL chuyển hướng.
     */
    public static String buildQueryUrl(Map<String, String> params) {
        if (params == null || params.isEmpty()) {
            return "";
        }
        List<String> fieldNames = new ArrayList<>(params.keySet());
        Collections.sort(fieldNames);
        StringBuilder query = new StringBuilder();
        for (String fieldName : fieldNames) {
            String fieldValue = params.get(fieldName);
            if (fieldValue != null && !fieldValue.isEmpty()
                    && !"vnp_SecureHash".equals(fieldName)
                    && !"vnp_SecureHashType".equals(fieldName)) {
                try {
                    query.append(URLEncoder.encode(fieldName, StandardCharsets.UTF_8.toString()))
                            .append('=')
                            .append(URLEncoder.encode(fieldValue, StandardCharsets.UTF_8.toString()))
                            .append('&');
                } catch (UnsupportedEncodingException e) {
                    query.append(fieldName).append('=').append(fieldValue).append('&');
                }
            }
        }
        if (!query.isEmpty()) {
            query.setLength(query.length() - 1);
        }
        return query.toString();
    }

    /**
     * Kiểm tra tính hợp lệ của chữ ký số vnp_SecureHash gửi từ VNPAY.
     */
    public static boolean verifySignature(Map<String, String> params, String secretKey) {
        if (params == null || secretKey == null) {
            return false;
        }
        String receivedHash = params.get("vnp_SecureHash");
        if (receivedHash == null || receivedHash.isBlank()) {
            return false;
        }
        String hashData = buildHashData(params);
        String calculatedHash = hmacSha512(secretKey, hashData);
        return receivedHash.equalsIgnoreCase(calculatedHash);
    }
}

