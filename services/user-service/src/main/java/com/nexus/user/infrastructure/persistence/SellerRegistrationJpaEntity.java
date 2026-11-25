package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "seller_registrations")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SellerRegistrationJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "store_name", nullable = false, length = 120)
    private String storeName;

    @Column(name = "store_slug", nullable = false, length = 150)
    private String storeSlug;

    @Column(name = "store_bio", columnDefinition = "TEXT")
    private String storeBio;

    @Column(name = "store_logo_url", columnDefinition = "TEXT")
    private String storeLogoUrl;

    @Column(name = "store_banner_url", columnDefinition = "TEXT")
    private String storeBannerUrl;

    @Column(name = "contact_email", length = 200)
    private String contactEmail;

    @Column(name = "contact_phone", length = 20)
    private String contactPhone;

    @Column(name = "pickup_address", nullable = false, length = 255)
    private String pickupAddress;

    @Column(name = "pickup_city", nullable = false, length = 100)
    private String pickupCity;

    @Column(name = "pickup_district", length = 100)
    private String pickupDistrict;

    @Column(name = "pickup_ward", length = 100)
    private String pickupWard;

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

    @Column(name = "identity_full_name", nullable = false, length = 120)
    private String identityFullName;

    @Column(name = "identity_number", nullable = false, length = 20)
    private String identityNumber;

    @Column(name = "identity_issue_date")
    private LocalDate identityIssueDate;

    @Column(name = "identity_issue_place", length = 150)
    private String identityIssuePlace;

    @Column(name = "cccd_front_url", nullable = false, columnDefinition = "TEXT")
    private String cccdFrontUrl;

    @Column(name = "cccd_back_url", nullable = false, columnDefinition = "TEXT")
    private String cccdBackUrl;

    @Column(name = "portrait_url", nullable = false, columnDefinition = "TEXT")
    private String portraitUrl;

    @Column(name = "business_type", nullable = false, length = 20)
    private String businessType; // INDIVIDUAL, HOUSEHOLD, ENTERPRISE

    @Column(name = "tax_code", nullable = false, length = 30)
    private String taxCode;

    @Column(name = "tax_registered_name", length = 200)
    private String taxRegisteredName;

    @Column(name = "tax_registered_address", columnDefinition = "TEXT")
    private String taxRegisteredAddress;

    @Column(name = "business_license_url", columnDefinition = "TEXT")
    private String businessLicenseUrl;

    @Column(name = "bank_code", nullable = false, length = 30)
    private String bankCode;

    @Column(name = "bank_account_number", nullable = false, length = 50)
    private String bankAccountNumber;

    @Column(name = "bank_account_holder", nullable = false, length = 120)
    private String bankAccountHolder;

    @Column(nullable = false, length = 30)
    private String status; // PENDING_APPROVAL, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "admin_note", columnDefinition = "TEXT")
    private String adminNote;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "vietqr_verified_at")
    private Instant vietqrVerifiedAt;

    @Column(name = "vietqr_tax_matched")
    private Boolean vietqrTaxMatched;

    @Column(name = "vietqr_lookup_status", length = 30)
    private String vietqrLookupStatus; // MATCHED, MISMATCH, NOT_FOUND, RATE_LIMITED

    @Column(name = "vietqr_business_name", columnDefinition = "TEXT")
    private String vietqrBusinessName;

    @Column(name = "vietqr_business_address", columnDefinition = "TEXT")
    private String vietqrBusinessAddress;

    @Column(name = "terms_accepted", nullable = false)
    private Boolean termsAccepted;

    @Version
    @Column(nullable = false)
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
        if (status == null) status = "PENDING_APPROVAL";
        if (businessType == null) businessType = "INDIVIDUAL";
        if (termsAccepted == null) termsAccepted = true;
        if (vietqrTaxMatched == null) vietqrTaxMatched = false;
        if (version == null) version = 0L;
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

