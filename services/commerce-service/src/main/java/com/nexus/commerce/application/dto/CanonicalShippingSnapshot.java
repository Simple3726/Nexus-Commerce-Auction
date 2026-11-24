package com.nexus.commerce.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Authoritative checkout/order shipping address JSON snapshot persisted in checkout.shipping_address
 * and orders.shipping_address. Retains flat delivery fields expected by downstream receiver parsers
 * while preserving server-resolved verification evidence, admin codes, and provenance.
 */
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CanonicalShippingSnapshot(
        UUID shippingAddressId,
        String addressType,
        String fullName,
        String phone,
        String street,
        String addressDetail,
        String ward,
        String district,
        String city,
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
        String snapshotSource,
        Instant resolvedAt
) {
}
