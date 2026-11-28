package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaEntity;
import lombok.Builder;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SellerRegistrationResponse(
        UUID id,
        UUID userId,
        String storeName,
        String storeSlug,
        String storeBio,
        String storeLogoUrl,
        String storeBannerUrl,
        String contactEmail,
        String contactPhone,
        String pickupAddress,
        String pickupCity,
        String pickupDistrict,
        String pickupWard,
        String pickupProvinceCode,
        String pickupWardCode,
        Long ghnProvinceId,
        Long ghnWardId,
        String ghnMappingStatus,
        String verifiedPickupAddress,
        String pickupAddressDetail,
        String addressVerificationStatus,
        String pickupLocationPrecision,
        String spatialVerificationStatus,
        Instant addressVerifiedAt,
        String addressVerificationFailureReason,
        String identityFullName,
        String identityNumber,
        LocalDate identityIssueDate,
        String identityIssuePlace,
        String cccdFrontUrl,
        String cccdBackUrl,
        String portraitUrl,
        String businessType,
        String taxCode,
        String taxRegisteredName,
        String taxRegisteredAddress,
        String businessLicenseUrl,
        String bankCode,
        String bankAccountNumber,
        String bankAccountHolder,
        String status,
        String rejectionReason,
        String adminNote,
        UUID reviewedBy,
        Instant reviewedAt,
        Instant vietqrVerifiedAt,
        Boolean vietqrTaxMatched,
        String vietqrLookupStatus,
        String vietqrBusinessName,
        String vietqrBusinessAddress,
        Boolean termsAccepted,
        Instant createdAt,
        Instant updatedAt
) {
    public static SellerRegistrationResponse fromEntity(SellerRegistrationJpaEntity entity) {
        if (entity == null) return null;
        return SellerRegistrationResponse.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .storeName(entity.getStoreName())
                .storeSlug(entity.getStoreSlug())
                .storeBio(entity.getStoreBio())
                .storeLogoUrl(entity.getStoreLogoUrl())
                .storeBannerUrl(entity.getStoreBannerUrl())
                .contactEmail(entity.getContactEmail())
                .contactPhone(entity.getContactPhone())
                .pickupAddress(entity.getPickupAddress())
                .pickupCity(entity.getPickupCity())
                .pickupDistrict(entity.getPickupDistrict())
                .pickupWard(entity.getPickupWard())
                .pickupProvinceCode(entity.getPickupProvinceCode())
                .pickupWardCode(entity.getPickupWardCode())
                .ghnProvinceId(entity.getGhnProvinceId())
                .ghnWardId(entity.getGhnWardId())
                .ghnMappingStatus(entity.getGhnMappingStatus())
                .verifiedPickupAddress(entity.getVerifiedPickupAddress())
                .pickupAddressDetail(entity.getPickupAddressDetail())
                .addressVerificationStatus(entity.getAddressVerificationStatus())
                .pickupLocationPrecision(entity.getPickupLocationPrecision())
                .spatialVerificationStatus(entity.getSpatialVerificationStatus())
                .addressVerifiedAt(entity.getAddressVerifiedAt())
                .addressVerificationFailureReason(entity.getAddressVerificationFailureReason())
                .identityFullName(entity.getIdentityFullName())
                .identityNumber(entity.getIdentityNumber())
                .identityIssueDate(entity.getIdentityIssueDate())
                .identityIssuePlace(entity.getIdentityIssuePlace())
                .cccdFrontUrl(entity.getCccdFrontUrl())
                .cccdBackUrl(entity.getCccdBackUrl())
                .portraitUrl(entity.getPortraitUrl())
                .businessType(entity.getBusinessType())
                .taxCode(entity.getTaxCode())
                .taxRegisteredName(entity.getTaxRegisteredName())
                .taxRegisteredAddress(entity.getTaxRegisteredAddress())
                .businessLicenseUrl(entity.getBusinessLicenseUrl())
                .bankCode(entity.getBankCode())
                .bankAccountNumber(entity.getBankAccountNumber())
                .bankAccountHolder(entity.getBankAccountHolder())
                .status(entity.getStatus())
                .rejectionReason(entity.getRejectionReason())
                .adminNote(entity.getAdminNote())
                .reviewedBy(entity.getReviewedBy())
                .reviewedAt(entity.getReviewedAt())
                .vietqrVerifiedAt(entity.getVietqrVerifiedAt())
                .vietqrTaxMatched(entity.getVietqrTaxMatched())
                .vietqrLookupStatus(entity.getVietqrLookupStatus())
                .vietqrBusinessName(entity.getVietqrBusinessName())
                .vietqrBusinessAddress(entity.getVietqrBusinessAddress())
                .termsAccepted(entity.getTermsAccepted())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

