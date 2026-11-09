package com.nexus.fulfillment.infrastructure.ghn;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * GHN configuration. Default base URL points to the GHN Dev/Staging gateway.
 * Production: https://online-gateway.ghn.vn/shiip/public-api
 * Address model: Vietnam 2-level administrative units (province + ward) only.
 */
@ConfigurationProperties(prefix = "ghn")
public record GhnProperties(
        String baseUrl,
        String token,
        long shopId,
        int connectTimeoutMs,
        int readTimeoutMs,
        int retryLimit,
        String webhookToken,
        String requiredNote,
        Parcel parcel,
        Sender sender
) {
    public GhnProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://dev-online-gateway.ghn.vn/shiip/public-api";
        }
        if (connectTimeoutMs <= 0) connectTimeoutMs = 3000;
        if (readTimeoutMs <= 0) readTimeoutMs = 8000;
        if (retryLimit < 0) retryLimit = 1;
        if (requiredNote == null || requiredNote.isBlank()) requiredNote = "CHOXEMHANGKHONGTHU";
        if (parcel == null) parcel = new Parcel(500, 20, 15, 10);
        if (sender == null) sender = new Sender(null, null, null, null, null);
    }

    /** Fallback parcel size per item when catalog has no weight/dimension data. */
    public record Parcel(int defaultItemWeightGrams, int lengthCm, int widthCm, int heightCm) {
        public Parcel {
            if (defaultItemWeightGrams <= 0) defaultItemWeightGrams = 500;
            if (lengthCm <= 0) lengthCm = 20;
            if (widthCm <= 0) widthCm = 15;
            if (heightCm <= 0) heightCm = 10;
        }
    }

    /** Pickup (warehouse) address, 2-level: ward + province names exactly as returned by GHN master data. */
    public record Sender(String name, String phone, String address, String wardName, String provinceName) {
        public Sender {
            if (name == null || name.isBlank()) name = "Nexus Store";
            if (phone == null || phone.isBlank()) phone = "0967567061";
            if (address == null || address.isBlank()) address = "72 Lê Thánh Tôn, Phường Sài Gòn, Hồ Chí Minh";
            if (wardName == null || wardName.isBlank()) wardName = "Phường Sài Gòn";
            if (provinceName == null || provinceName.isBlank()) provinceName = "Hồ Chí Minh";
        }
    }
}

