package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Authoritative internal user address snapshot exposed over X-Internal-Token APIs.
 * Mirrors persisted user_svc.user_addresses data faithfully without fabricating coordinates or verification metadata.
 */
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InternalUserAddressResponse(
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
    public static InternalUserAddressResponse from(UserAddressResponse address) {
        if (address == null) {
            return null;
        }
        return InternalUserAddressResponse.builder()
                .addressId(address.id())
                .userId(address.userId())
                .addressType(address.addressType())
                .label(address.label())
                .recipientName(address.recipientName())
                .phoneNumber(address.phoneNumber())
                .streetAddress(address.streetAddress())
                .addressDetail(address.addressDetail())
                .ward(address.ward())
                .province(address.province())
                .country(address.country())
                .fullAddress(address.fullAddress())
                .formattedAddress(address.formattedAddress())
                .provinceCode(address.provinceCode())
                .wardCode(address.wardCode())
                .ghnProvinceId(address.ghnProvinceId())
                .ghnWardId(address.ghnWardId())
                .ghnMappingStatus(address.ghnMappingStatus())
                .adminCatalogVersion(address.adminCatalogVersion())
                .verificationStatus(address.verificationStatus())
                .verificationProvider(address.verificationProvider())
                .locationPrecision(address.locationPrecision())
                .spatialVerificationStatus(address.spatialVerificationStatus())
                .verifiedAt(address.verifiedAt())
                .verifiedStreetAddress(address.verifiedStreetAddress())
                .latitude(address.latitude())
                .longitude(address.longitude())
                .providerPlaceId(address.providerPlaceId())
                .mapProvider(address.mapProvider())
                .isDefault(address.isDefault())
                .build();
    }
}
