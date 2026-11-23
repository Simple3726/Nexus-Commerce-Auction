package com.nexus.user.domain.model.address;

import java.math.BigDecimal;
import java.time.Instant;

public record VerificationResult(
        AddressVerificationStatus status,
        String catalogVersion,
        String provinceCode,
        String provinceName,
        String wardCode,
        String wardName,
        Long ghnProvinceId,
        Long ghnWardId,
        GhnMappingStatus ghnMappingStatus,
        AddressPrecision precision,
        SpatialVerificationState spatialVerification,
        String provider,
        String providerPlaceId,
        String providerReference,
        String verifiedStreetAddress,
        String formattedAddress,
        BigDecimal latitude,
        BigDecimal longitude,
        Instant verifiedAt,
        AddressFailureReason failureReason,
        String failureMessage,
        PinConfirmationChallengeData pinChallenge
) {
    public VerificationResult(
            AddressVerificationStatus status,
            String catalogVersion,
            String provinceCode,
            String provinceName,
            String wardCode,
            String wardName,
            Long ghnProvinceId,
            Long ghnWardId,
            GhnMappingStatus ghnMappingStatus,
            AddressPrecision precision,
            SpatialVerificationState spatialVerification,
            String provider,
            String providerPlaceId,
            String providerReference,
            String verifiedStreetAddress,
            String formattedAddress,
            BigDecimal latitude,
            BigDecimal longitude,
            Instant verifiedAt,
            AddressFailureReason failureReason,
            String failureMessage
    ) {
        this(
                status, catalogVersion, provinceCode, provinceName, wardCode, wardName,
                ghnProvinceId, ghnWardId, ghnMappingStatus, precision, spatialVerification,
                provider, providerPlaceId, providerReference, verifiedStreetAddress,
                formattedAddress, latitude, longitude, verifiedAt, failureReason, failureMessage,
                null
        );
    }

    public boolean isVerified() {
        return status == AddressVerificationStatus.VERIFIED;
    }

    public boolean isPinConfirmed() {
        return status == AddressVerificationStatus.PIN_CONFIRMED;
    }

    public boolean isAcceptedForWrite() {
        return status == AddressVerificationStatus.VERIFIED || status == AddressVerificationStatus.PIN_CONFIRMED;
    }

    public boolean needsPinConfirmation() {
        return !isAcceptedForWrite()
                && failureReason == AddressFailureReason.PIN_CONFIRMATION_REQUIRED
                && pinChallenge != null;
    }
}
