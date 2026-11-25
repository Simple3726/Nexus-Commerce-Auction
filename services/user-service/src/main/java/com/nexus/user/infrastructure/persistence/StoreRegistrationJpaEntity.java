package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * JPA Entity biểu diễn đơn đăng ký mở gian hàng (Store Registration / Merchant KYC).
 */
@Entity
@Table(name = "store_registrations")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StoreRegistrationJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "store_name", nullable = false, length = 120)
    private String storeName;

    @Column(name = "phone", nullable = false, length = 20)
    private String phone;

    @Column(name = "email", nullable = false, length = 200)
    private String email;

    @Column(name = "business_type", nullable = false, length = 30)
    private String businessType; // INDIVIDUAL, HOUSEHOLD, ENTERPRISE

    @Column(name = "identification_number", nullable = false, length = 50)
    private String identificationNumber;

    @Column(name = "pickup_address", nullable = false, length = 255)
    private String pickupAddress;

    @Column(name = "city", nullable = false, length = 100)
    private String city;

    @Column(name = "ward", length = 100)
    private String ward;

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
    private java.math.BigDecimal pickupLatitude;

    @Column(name = "pickup_longitude", precision = 10, scale = 7)
    private java.math.BigDecimal pickupLongitude;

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

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "bank_name", length = 100)
    private String bankName;

    @Column(name = "bank_account_number", length = 50)
    private String bankAccountNumber;

    @Column(name = "bank_account_holder", length = 150)
    private String bankAccountHolder;

    @Column(name = "cccd_front_url", columnDefinition = "TEXT")
    private String cccdFrontUrl;

    @Column(name = "cccd_back_url", columnDefinition = "TEXT")
    private String cccdBackUrl;

    @Column(name = "tax_document_url", columnDefinition = "TEXT")
    private String taxDocumentUrl;

    @Column(name = "status", nullable = false, length = 30)
    private String status; // PENDING_REVIEW, APPROVED, REJECTED

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
        if (status == null) status = "PENDING_REVIEW";
        if (businessType == null) businessType = "INDIVIDUAL";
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

