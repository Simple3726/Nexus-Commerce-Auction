package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * JPA Entity cho bảng user_addresses (Address Management + Interactive Map GPS Coordinates).
 */
@Entity
@Table(name = "user_addresses")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserAddressJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "label", nullable = false, length = 80)
    private String label;

    @Column(name = "recipient_name", nullable = false, length = 100)
    private String recipientName;

    @Column(name = "phone_number", nullable = false, length = 20)
    private String phoneNumber;

    @Column(name = "province", nullable = false, length = 100)
    private String province;

    @Column(name = "ward", length = 100)
    private String ward;

    @Column(name = "street_address", nullable = false, length = 255)
    private String streetAddress;

    @Column(name = "full_address", nullable = false, length = 500)
    private String fullAddress;

    @Column(name = "country", nullable = false, length = 80)
    private String country;

    @Column(name = "delivery_notes", length = 255)
    private String deliveryNotes;

    @Column(name = "latitude", precision = 10, scale = 7)
    private BigDecimal latitude;

    @Column(name = "longitude", precision = 10, scale = 7)
    private BigDecimal longitude;

    @Column(name = "provider_place_id", length = 255)
    private String providerPlaceId;

    @Column(name = "map_provider", length = 30)
    private String mapProvider;

    @Column(name = "address_type", nullable = false, length = 20)
    private String addressType;

    @Column(name = "province_code", length = 32)
    private String provinceCode;

    @Column(name = "ward_code", length = 32)
    private String wardCode;

    @Column(name = "ghn_province_id")
    private Long ghnProvinceId;

    @Column(name = "ghn_ward_id")
    private Long ghnWardId;

    @Column(name = "ghn_mapping_status", nullable = false, length = 30)
    private String ghnMappingStatus;

    @Column(name = "admin_catalog_version", length = 40)
    private String adminCatalogVersion;

    @Column(name = "verified_street_address", length = 255)
    private String verifiedStreetAddress;

    @Column(name = "address_detail", length = 255)
    private String addressDetail;

    @Column(name = "formatted_address", length = 500)
    private String formattedAddress;

    @Column(name = "verification_status", nullable = false, length = 30)
    private String verificationStatus;

    @Column(name = "verification_provider", length = 40)
    private String verificationProvider;

    @Column(name = "location_precision", nullable = false, length = 40)
    private String locationPrecision;

    @Column(name = "spatial_verification_status", nullable = false, length = 40)
    private String spatialVerificationStatus;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "verification_failure_reason", length = 64)
    private String verificationFailureReason;

    @Column(name = "verification_metadata", columnDefinition = "TEXT")
    private String verificationMetadata;

    @Column(name = "is_default", nullable = false)
    private Boolean isDefault;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
        if (label == null || label.isBlank()) label = "Home";
        if (country == null || country.isBlank()) country = "Vietnam";
        if (mapProvider == null || mapProvider.isBlank()) mapProvider = "GOOGLE_PLACES";
        if (addressType == null || addressType.isBlank()) addressType = "SHIPPING";
        if (ghnMappingStatus == null || ghnMappingStatus.isBlank()) ghnMappingStatus = "UNMAPPED";
        if (verificationStatus == null || verificationStatus.isBlank()) verificationStatus = "UNVERIFIED";
        if (locationPrecision == null || locationPrecision.isBlank()) locationPrecision = "UNKNOWN";
        if (spatialVerificationStatus == null || spatialVerificationStatus.isBlank()) spatialVerificationStatus = "NOT_AVAILABLE";
        if (isDefault == null) isDefault = false;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}

