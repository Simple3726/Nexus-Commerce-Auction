package com.nexus.commerce.infrastructure.gateway.vnpay;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class VnPayCryptoUtilsTest {

    private static final String TEST_SECRET = "23456789ABCDEF0123456789ABCDEF01";

    @Test
    @DisplayName("hmacSha512: Should calculate consistent HMAC-SHA512 hash")
    void shouldCalculateHmacSha512() {
        String data = "vnp_Amount=10000000&vnp_Command=pay&vnp_TmnCode=VNPAYTEST";
        String hash1 = VnPayCryptoUtils.hmacSha512(TEST_SECRET, data);
        String hash2 = VnPayCryptoUtils.hmacSha512(TEST_SECRET, data);

        assertThat(hash1).isNotNull().hasSize(128); // 64 bytes = 128 hex chars
        assertThat(hash1).isEqualTo(hash2);
    }

    @Test
    @DisplayName("buildHashData: Should sort keys alphabetically and ignore vnp_SecureHash")
    void shouldSortKeysAlphabetically() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", "VNPAYTEST");
        params.put("vnp_Amount", "10000000");
        params.put("vnp_SecureHash", "IGNORED_HASH");
        params.put("vnp_SecureHashType", "SHA256");

        String hashData = VnPayCryptoUtils.buildHashData(params);

        // Alphabetical order: vnp_Amount -> vnp_Command -> vnp_TmnCode
        assertThat(hashData).isEqualTo("vnp_Amount=10000000&vnp_Command=pay&vnp_TmnCode=VNPAYTEST");
    }

    @Test
    @DisplayName("verifySignature: Should verify valid signature correctly")
    void shouldVerifyValidSignature() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_Amount", "5000000");
        params.put("vnp_TxnRef", "ORD123_1");
        params.put("vnp_ResponseCode", "00");

        String hashData = VnPayCryptoUtils.buildHashData(params);
        String expectedHash = VnPayCryptoUtils.hmacSha512(TEST_SECRET, hashData);
        params.put("vnp_SecureHash", expectedHash);

        boolean isValid = VnPayCryptoUtils.verifySignature(params, TEST_SECRET);
        assertThat(isValid).isTrue();
    }

    @Test
    @DisplayName("verifySignature: Should reject tampered or invalid signature")
    void shouldRejectInvalidSignature() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_Amount", "5000000");
        params.put("vnp_TxnRef", "ORD123_1");
        params.put("vnp_SecureHash", "TAMPERED_HASH_VALUE");

        boolean isValid = VnPayCryptoUtils.verifySignature(params, TEST_SECRET);
        assertThat(isValid).isFalse();
    }
}
