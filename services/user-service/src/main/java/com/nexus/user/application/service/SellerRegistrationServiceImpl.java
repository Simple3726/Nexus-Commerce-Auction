package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.CheckSlugResponse;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.dto.TaxVerificationResult;
import com.nexus.user.application.dto.UpdateSellerRegistrationRequest;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.event.SellerRegistrationSubmitted;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SellerRegistrationServiceImpl implements SellerRegistrationService {

    private final SellerRegistrationJpaRepository registrationRepository;
    private final StoreJpaRepository storeRepository;
    private final UserRepository userRepository;
    private final TaxLookupPort taxLookupPort;
    private final DomainEventPublisher eventPublisher;
    private final AddressVerificationService addressVerificationService;

    @Autowired(required = false)
    private KycMediaUrlValidator kycMediaUrlValidator;

    private String validateDocumentUrl(String rawUrl, String fieldName) {
        if (kycMediaUrlValidator != null) {
            return kycMediaUrlValidator.validateOptional(rawUrl, fieldName);
        }
        return KycMediaUrlValidator.validateOptional(rawUrl, fieldName, null);
    }

    @Override
    @Transactional
    public SellerRegistrationResponse submitRegistration(UUID userId, SubmitSellerRegistrationRequest request) {
        log.info("Processing seller registration submission for userId: {}", userId);

        // 1. Verify user exists and is active
        var user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new BusinessException(UserErrorCode.USR_ACCOUNT_INACTIVE);
        }

        // 2. Check if user already owns an active store
        if (storeRepository.existsBySellerId(userId)) {
            throw new BusinessException(UserErrorCode.USR_STORE_ALREADY_EXISTS);
        }

        // 3. Check if user has an ongoing pending registration
        if (registrationRepository.existsByUserIdAndStatusIn(userId, List.of("PENDING_APPROVAL", "UNDER_REVIEW"))) {
            throw new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_ALREADY_PENDING);
        }

        // 4. Validate slug uniqueness
        String cleanSlug = request.storeSlug().trim().toLowerCase(Locale.ROOT);
        if (storeRepository.existsBySlug(cleanSlug)) {
            throw new BusinessException(UserErrorCode.USR_STORE_SLUG_ALREADY_EXISTS);
        }

        // 5. Pre-verify tax code via VietQR (Adapter with Redis cache and soft fallback)
        TaxVerificationResult taxResult = taxLookupPort.verifyTaxCode(request.taxCode());
        String lookupStatus;
        if (taxResult.isValid()) {
            lookupStatus = "MATCHED";
        } else if (taxResult.statusMessage() != null && taxResult.statusMessage().contains("429")) {
            lookupStatus = "RATE_LIMITED";
        } else {
            lookupStatus = "NOT_FOUND";
        }

        // 5.5 Verify pickup/warehouse address through shared policy
        VerificationResult verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                "SELLER_REGISTRATION",
                null,
                userId,
                "CREATE",
                trimOrNull(request.pickupProvinceCode()),
                request.pickupCity().trim(),
                trimOrNull(request.pickupWardCode()),
                trimOrNull(request.pickupWard()),
                request.pickupAddress().trim(),
                trimOrNull(request.pickupAddressDetail()),
                trimOrNull(request.pickupProviderPlaceId()),
                request.pickupLatitude(),
                request.pickupLongitude(),
                trimOrNull(request.verificationStatus()),
                request.verified(),
                trimOrNull(request.verificationToken()),
                "Vietnam",
                trimOrNull(request.pinConfirmationToken())
        ));

        // 6. Build and save registration entity
        SellerRegistrationJpaEntity entity = SellerRegistrationJpaEntity.builder()
                .userId(userId)
                .storeName(request.storeName().trim())
                .storeSlug(cleanSlug)
                .storeBio(request.storeBio())
                .storeLogoUrl(request.storeLogoUrl())
                .storeBannerUrl(request.storeBannerUrl())
                .contactEmail(request.contactEmail() != null ? request.contactEmail().trim() : user.getEmail())
                .contactPhone(request.contactPhone() != null ? request.contactPhone().trim() : user.getPhone())
                .pickupAddress(verification.isVerified() && verification.verifiedStreetAddress() != null
                        ? verification.verifiedStreetAddress()
                        : request.pickupAddress().trim())
                .pickupCity(verification.provinceName() != null ? verification.provinceName() : request.pickupCity().trim())
                .pickupDistrict(request.pickupDistrict())
                .pickupWard(verification.wardName() != null ? verification.wardName() : request.pickupWard())
                .pickupProvinceCode(verification.provinceCode())
                .pickupWardCode(verification.wardCode())
                .ghnProvinceId(verification.ghnProvinceId())
                .ghnWardId(verification.ghnWardId())
                .ghnMappingStatus(verification.ghnMappingStatus() != null ? verification.ghnMappingStatus().name() : GhnMappingStatus.UNMAPPED.name())
                .adminCatalogVersion(verification.catalogVersion())
                .verifiedPickupAddress(verification.isVerified() ? verification.verifiedStreetAddress() : null)
                .pickupAddressDetail(trimOrNull(request.pickupAddressDetail()))
                .pickupFormattedAddress(verification.formattedAddress())
                .pickupLatitude(verification.isAcceptedForWrite() ? verification.latitude() : request.pickupLatitude())
                .pickupLongitude(verification.isAcceptedForWrite() ? verification.longitude() : request.pickupLongitude())
                .pickupProviderPlaceId(verification.isAcceptedForWrite() ? verification.providerPlaceId() : trimOrNull(request.pickupProviderPlaceId()))
                .addressVerificationStatus(verification.status().name())
                .addressVerificationProvider(verification.provider())
                .pickupLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name())
                .spatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name())
                .addressVerifiedAt(verification.verifiedAt())
                .addressVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null)
                .identityFullName(request.identityFullName().trim())
                .identityNumber(request.identityNumber().trim())
                .identityIssueDate(request.identityIssueDate())
                .identityIssuePlace(request.identityIssuePlace())
                .cccdFrontUrl(validateDocumentUrl(request.cccdFrontUrl(), "cccd_front_url"))
                .cccdBackUrl(validateDocumentUrl(request.cccdBackUrl(), "cccd_back_url"))
                .portraitUrl(validateDocumentUrl(request.portraitUrl(), "portrait_url"))
                .businessType(request.businessType() != null ? request.businessType() : "INDIVIDUAL")
                .taxCode(request.taxCode().trim())
                .taxRegisteredName(request.taxRegisteredName())
                .taxRegisteredAddress(request.taxRegisteredAddress())
                .businessLicenseUrl(validateDocumentUrl(request.businessLicenseUrl(), "business_license_url"))
                .bankCode(request.bankCode().trim())
                .bankAccountNumber(request.bankAccountNumber().trim())
                .bankAccountHolder(request.bankAccountHolder().trim())
                .status("PENDING_APPROVAL")
                .termsAccepted(Boolean.TRUE.equals(request.termsAccepted()))
                .vietqrVerifiedAt(Instant.now())
                .vietqrTaxMatched(taxResult.isValid())
                .vietqrLookupStatus(lookupStatus)
                .vietqrBusinessName(taxResult.businessName())
                .vietqrBusinessAddress(taxResult.address())
                .build();

        SellerRegistrationJpaEntity saved = registrationRepository.save(entity);

        // 7. Publish Domain Event via Transactional Outbox (Notification to Admins)
        var event = new SellerRegistrationSubmitted(
                UUID.randomUUID().toString(),
                "user.seller_registration_submitted.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                saved.getId(),
                saved.getUserId(),
                saved.getStoreName(),
                saved.getStoreSlug(),
                saved.getTaxCode(),
                saved.getContactEmail(),
                saved.getContactPhone()
        );
        eventPublisher.publish("SELLER_REGISTRATION", saved.getId().toString(), "user.seller_registration_submitted.v1", event);
        log.info("Seller registration created with ID: {}", saved.getId());

        return SellerRegistrationResponse.fromEntity(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public SellerRegistrationResponse getCurrentRegistration(UUID userId) {
        return registrationRepository.findTopByUserIdOrderByCreatedAtDesc(userId)
                .map(SellerRegistrationResponse::fromEntity)
                .orElse(null);
    }

    @Override
    @Transactional
    public SellerRegistrationResponse updateRegistration(UUID userId, UUID registrationId, UpdateSellerRegistrationRequest request) {
        log.info("Updating seller registration ID {} for userId {}", registrationId, userId);

        SellerRegistrationJpaEntity entity = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_NOT_FOUND));

        if (!entity.getUserId().equals(userId)) {
            throw new BusinessException(UserErrorCode.USR_FORBIDDEN);
        }

        // Can only resubmit if previously REJECTED
        if (!"REJECTED".equalsIgnoreCase(entity.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_ALREADY_PROCESSED);
        }

        String cleanSlug = request.storeSlug().trim().toLowerCase(Locale.ROOT);
        if (!cleanSlug.equalsIgnoreCase(entity.getStoreSlug()) && storeRepository.existsBySlug(cleanSlug)) {
            throw new BusinessException(UserErrorCode.USR_STORE_SLUG_ALREADY_EXISTS);
        }

        // Re-verify tax code
        TaxVerificationResult taxResult = taxLookupPort.verifyTaxCode(request.taxCode());
        String lookupStatus = taxResult.isValid() ? "MATCHED" :
                (taxResult.statusMessage() != null && taxResult.statusMessage().contains("429") ? "RATE_LIMITED" : "NOT_FOUND");

        // Re-verify pickup/warehouse address through shared policy
        VerificationResult verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                "SELLER_REGISTRATION",
                registrationId,
                userId,
                "RESUBMIT",
                trimOrNull(request.pickupProvinceCode()),
                request.pickupCity().trim(),
                trimOrNull(request.pickupWardCode()),
                trimOrNull(request.pickupWard()),
                request.pickupAddress().trim(),
                trimOrNull(request.pickupAddressDetail()),
                trimOrNull(request.pickupProviderPlaceId()),
                request.pickupLatitude(),
                request.pickupLongitude(),
                trimOrNull(request.verificationStatus()),
                request.verified(),
                trimOrNull(request.verificationToken()),
                "Vietnam",
                trimOrNull(request.pinConfirmationToken())
        ));

        entity.setStoreName(request.storeName().trim());
        entity.setStoreSlug(cleanSlug);
        entity.setStoreBio(request.storeBio());
        entity.setStoreLogoUrl(request.storeLogoUrl());
        entity.setStoreBannerUrl(request.storeBannerUrl());
        entity.setContactEmail(request.contactEmail() != null ? request.contactEmail().trim() : entity.getContactEmail());
        entity.setContactPhone(request.contactPhone() != null ? request.contactPhone().trim() : entity.getContactPhone());
        entity.setPickupAddress(verification.isVerified() && verification.verifiedStreetAddress() != null
                ? verification.verifiedStreetAddress()
                : request.pickupAddress().trim());
        entity.setPickupCity(verification.provinceName() != null ? verification.provinceName() : request.pickupCity().trim());
        entity.setPickupDistrict(request.pickupDistrict());
        entity.setPickupWard(verification.wardName() != null ? verification.wardName() : request.pickupWard());
        entity.setPickupProvinceCode(verification.provinceCode());
        entity.setPickupWardCode(verification.wardCode());
        entity.setGhnProvinceId(verification.ghnProvinceId());
        entity.setGhnWardId(verification.ghnWardId());
        entity.setGhnMappingStatus(verification.ghnMappingStatus() != null ? verification.ghnMappingStatus().name() : GhnMappingStatus.UNMAPPED.name());
        entity.setAdminCatalogVersion(verification.catalogVersion());
        entity.setVerifiedPickupAddress(verification.isVerified() ? verification.verifiedStreetAddress() : null);
        entity.setPickupAddressDetail(trimOrNull(request.pickupAddressDetail()));
        entity.setPickupFormattedAddress(verification.formattedAddress());
        entity.setPickupLatitude(verification.isAcceptedForWrite() ? verification.latitude() : request.pickupLatitude());
        entity.setPickupLongitude(verification.isAcceptedForWrite() ? verification.longitude() : request.pickupLongitude());
        entity.setPickupProviderPlaceId(verification.isAcceptedForWrite() ? verification.providerPlaceId() : trimOrNull(request.pickupProviderPlaceId()));
        entity.setAddressVerificationStatus(verification.status().name());
        entity.setAddressVerificationProvider(verification.provider());
        entity.setPickupLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name());
        entity.setSpatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name());
        entity.setAddressVerifiedAt(verification.verifiedAt());
        entity.setAddressVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null);
        entity.setIdentityFullName(request.identityFullName().trim());
        entity.setIdentityNumber(request.identityNumber().trim());
        entity.setIdentityIssueDate(request.identityIssueDate());
        entity.setIdentityIssuePlace(request.identityIssuePlace());
        entity.setCccdFrontUrl(validateDocumentUrl(request.cccdFrontUrl(), "cccd_front_url"));
        entity.setCccdBackUrl(validateDocumentUrl(request.cccdBackUrl(), "cccd_back_url"));
        entity.setPortraitUrl(validateDocumentUrl(request.portraitUrl(), "portrait_url"));
        entity.setBusinessType(request.businessType() != null ? request.businessType() : entity.getBusinessType());
        entity.setTaxCode(request.taxCode().trim());
        entity.setTaxRegisteredName(request.taxRegisteredName());
        entity.setTaxRegisteredAddress(request.taxRegisteredAddress());
        entity.setBusinessLicenseUrl(validateDocumentUrl(request.businessLicenseUrl(), "business_license_url"));
        entity.setBankCode(request.bankCode().trim());
        entity.setBankAccountNumber(request.bankAccountNumber().trim());
        entity.setBankAccountHolder(request.bankAccountHolder().trim());
        entity.setStatus("PENDING_APPROVAL");
        entity.setRejectionReason(null);
        entity.setVietqrVerifiedAt(Instant.now());
        entity.setVietqrTaxMatched(taxResult.isValid());
        entity.setVietqrLookupStatus(lookupStatus);
        entity.setVietqrBusinessName(taxResult.businessName());
        entity.setVietqrBusinessAddress(taxResult.address());

        SellerRegistrationJpaEntity saved = registrationRepository.save(entity);

        var event = new SellerRegistrationSubmitted(
                UUID.randomUUID().toString(),
                "user.seller_registration_submitted.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                saved.getId(),
                saved.getUserId(),
                saved.getStoreName(),
                saved.getStoreSlug(),
                saved.getTaxCode(),
                saved.getContactEmail(),
                saved.getContactPhone()
        );
        eventPublisher.publish("SELLER_REGISTRATION", saved.getId().toString(), "user.seller_registration_submitted.v1", event);

        return SellerRegistrationResponse.fromEntity(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public CheckSlugResponse checkSlugAvailability(String slug) {
        if (slug == null || slug.isBlank()) {
            return new CheckSlugResponse(slug, false);
        }
        String cleanSlug = slug.trim().toLowerCase(Locale.ROOT);
        boolean exists = storeRepository.existsBySlug(cleanSlug);
        return new CheckSlugResponse(cleanSlug, !exists);
    }

    private static String trimOrNull(String val) {
        return (val != null && !val.isBlank()) ? val.trim() : null;
    }
}

