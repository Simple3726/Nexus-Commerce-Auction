package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Authoritative internal lookup port against user-service saved addresses.
 */
public interface UserAddressClientPort {

    Optional<UserAddressSnapshot> getUserAddress(UUID userId, UUID addressId);

    default Optional<UserAddressSnapshot> getDefaultUserAddress(UUID userId) {
        return Optional.empty();
    }

    record UserAddressSnapshot(
            UUID addressId,
            UUID userId,
            String addressType,
            String label,
            String recipientName,
            String phoneNumber,
            String streetAddress,
            String addressDetail,
            String ward,
            String province,
            String country,
            String fullAddress,
            String formattedAddress,
            String provinceCode,
            String wardCode,
            Long ghnProvinceId,
            Long ghnWardId,
            String ghnMappingStatus,
            String adminCatalogVersion,
            String verificationStatus,
            String verificationProvider,
            String locationPrecision,
            String spatialVerificationStatus,
            Instant verifiedAt,
            String verifiedStreetAddress,
            BigDecimal latitude,
            BigDecimal longitude,
            String providerPlaceId,
            String mapProvider,
            Boolean isDefault
    ) {
    }
}
