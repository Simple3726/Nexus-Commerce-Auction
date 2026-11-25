package com.nexus.user.domain.model.address;

import java.math.BigDecimal;
import java.util.UUID;

public record AddressVerificationCommand(
        String targetType,
        UUID targetId,
        UUID userId,
        String actionType,
        String provinceCode,
        String provinceName,
        String wardCode,
        String wardName,
        String streetAddress,
        String addressDetail,
        String providerPlaceId,
        BigDecimal clientLatitude,
        BigDecimal clientLongitude,
        String clientVerificationStatus,
        Boolean clientVerifiedFlag,
        String verificationToken,
        String country,
        String pinConfirmationToken
) {
    public AddressVerificationCommand(
            String targetType,
            UUID targetId,
            UUID userId,
            String actionType,
            String provinceCode,
            String provinceName,
            String wardCode,
            String wardName,
            String streetAddress,
            String addressDetail,
            String providerPlaceId,
            BigDecimal clientLatitude,
            BigDecimal clientLongitude,
            String clientVerificationStatus,
            Boolean clientVerifiedFlag
    ) {
        this(
                targetType, targetId, userId, actionType,
                provinceCode, provinceName, wardCode, wardName,
                streetAddress, addressDetail, providerPlaceId,
                clientLatitude, clientLongitude, clientVerificationStatus, clientVerifiedFlag,
                null, "Vietnam", null
        );
    }

    public AddressVerificationCommand(
            String targetType,
            UUID targetId,
            UUID userId,
            String actionType,
            String provinceCode,
            String provinceName,
            String wardCode,
            String wardName,
            String streetAddress,
            String addressDetail,
            String providerPlaceId,
            BigDecimal clientLatitude,
            BigDecimal clientLongitude,
            String clientVerificationStatus,
            Boolean clientVerifiedFlag,
            String verificationToken
    ) {
        this(
                targetType, targetId, userId, actionType,
                provinceCode, provinceName, wardCode, wardName,
                streetAddress, addressDetail, providerPlaceId,
                clientLatitude, clientLongitude, clientVerificationStatus, clientVerifiedFlag,
                verificationToken, "Vietnam", null
        );
    }

    public AddressVerificationCommand(
            String targetType,
            UUID targetId,
            UUID userId,
            String actionType,
            String provinceCode,
            String provinceName,
            String wardCode,
            String wardName,
            String streetAddress,
            String addressDetail,
            String providerPlaceId,
            BigDecimal clientLatitude,
            BigDecimal clientLongitude,
            String clientVerificationStatus,
            Boolean clientVerifiedFlag,
            String verificationToken,
            String country
    ) {
        this(
                targetType, targetId, userId, actionType,
                provinceCode, provinceName, wardCode, wardName,
                streetAddress, addressDetail, providerPlaceId,
                clientLatitude, clientLongitude, clientVerificationStatus, clientVerifiedFlag,
                verificationToken, country, null
        );
    }
}
