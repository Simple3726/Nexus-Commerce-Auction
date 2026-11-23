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
        String failureMessage
) {
    public boolean isVerified() {
        return status == AddressVerificationStatus.VERIFIED;
    }
}
