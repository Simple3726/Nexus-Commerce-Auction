package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "stores")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StoreJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "seller_id", nullable = false, unique = true)
    private UUID sellerId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, unique = true, length = 150)
    private String slug;

    @Column(columnDefinition = "TEXT")
    private String bio;

    @Column(name = "logo_url", columnDefinition = "TEXT")
    private String logoUrl;

    @Column(name = "banner_url", columnDefinition = "TEXT")
    private String bannerUrl;

    @Column(name = "contact_email", length = 200)
    private String contactEmail;

    @Column(name = "contact_phone", length = 20)
    private String contactPhone;

    @Column(name = "pickup_address", nullable = false, length = 255)
    private String pickupAddress;

    @Column(name = "pickup_ward", length = 100)
    private String pickupWard;

    @Column(name = "pickup_district", length = 100)
    private String pickupDistrict;

    @Column(name = "pickup_city", nullable = false, length = 100)
    private String pickupCity;

    @Column(name = "pickup_province_code", length = 32)
    private String pickupProvinceCode;

    @Column(name = "pickup_ward_code", length = 32)
    private String pickupWardCode;

    @Column(name = "ghn_province_id")
    private Long ghnProvinceId;

    @Column(name = "ghn_ward_id")
    private Long ghnWardId;

    @Column(name = "ghn_mapping_status", nullable = false, length = 30)
    private String ghnMappingStatus;

    @Column(name = "admin_catalog_version", length = 40)
    private String adminCatalogVersion;

    @Column(name = "verified_pickup_address", length = 255)
    private String verifiedPickupAddress;

    @Column(name = "pickup_address_detail", length = 255)
    private String pickupAddressDetail;

    @Column(name = "pickup_formatted_address", length = 500)
    private String pickupFormattedAddress;

    @Column(name = "pickup_latitude", precision = 10, scale = 7)
    private BigDecimal pickupLatitude;

    @Column(name = "pickup_longitude", precision = 10, scale = 7)
    private BigDecimal pickupLongitude;

    @Column(name = "pickup_provider_place_id", length = 255)
    private String pickupProviderPlaceId;

    @Column(name = "address_verification_status", nullable = false, length = 30)
    private String addressVerificationStatus;

    @Column(name = "address_verification_provider", length = 40)
    private String addressVerificationProvider;

    @Column(name = "pickup_location_precision", nullable = false, length = 40)
    private String pickupLocationPrecision;

    @Column(name = "spatial_verification_status", nullable = false, length = 40)
    private String spatialVerificationStatus;

    @Column(name = "address_verified_at")
    private Instant addressVerifiedAt;

    @Column(name = "address_verification_failure_reason", length = 64)
    private String addressVerificationFailureReason;

    @Column(nullable = false, length = 20)
    private String status; // ACTIVE, SUSPENDED, CLOSED

    @Column(precision = 3, scale = 2, nullable = false)
    private BigDecimal rating;

    @Column(name = "total_sales", nullable = false)
    private Integer totalSales;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
        if (status == null) status = "ACTIVE";
        if (rating == null) rating = BigDecimal.valueOf(5.00);
        if (totalSales == null) totalSales = 0;
        if (ghnMappingStatus == null) ghnMappingStatus = "UNMAPPED";
        if (addressVerificationStatus == null) addressVerificationStatus = "UNVERIFIED";
        if (pickupLocationPrecision == null) pickupLocationPrecision = "UNKNOWN";
        if (spatialVerificationStatus == null) spatialVerificationStatus = "NOT_AVAILABLE";
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}

