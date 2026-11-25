package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.AdminReviewSellerRegistrationRequest;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.TaxVerificationResult;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.event.SellerRegistrationReviewed;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserRole;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminSellerRegistrationServiceImpl implements AdminSellerRegistrationService {

    private final SellerRegistrationJpaRepository registrationRepository;
    private final StoreJpaRepository storeRepository;
    private final UserRepository userRepository;
    private final WalletJpaRepository walletRepository;
    private final TaxLookupPort taxLookupPort;
    private final DomainEventPublisher eventPublisher;
    private final AddressVerificationService addressVerificationService;

    @Override
    @Transactional(readOnly = true)
    public Page<SellerRegistrationResponse> getRegistrations(String status, String query, Pageable pageable) {
        String cleanStatus = (status != null && !status.isBlank()) ? status.trim().toUpperCase() : null;
        String cleanQuery = (query != null && !query.isBlank()) ? query.trim() : null;

        return registrationRepository.searchRegistrations(cleanStatus, cleanQuery, pageable)
                .map(SellerRegistrationResponse::fromEntity);
    }

    @Override
    @Transactional(readOnly = true)
    public SellerRegistrationResponse getRegistrationById(UUID registrationId) {
        return registrationRepository.findById(registrationId)
                .map(SellerRegistrationResponse::fromEntity)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_NOT_FOUND));
    }

    @Override
    public TaxVerificationResult verifyTaxCode(String taxCode) {
        return taxLookupPort.verifyTaxCode(taxCode);
    }

    @Override
    @Transactional
    public SellerRegistrationResponse reviewRegistration(UUID adminId, UUID registrationId, AdminReviewSellerRegistrationRequest request) {
        log.info("Admin {} reviewing registration {} with action {}", adminId, registrationId, request.action());

        SellerRegistrationJpaEntity reg = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_NOT_FOUND));

        if (!"PENDING_APPROVAL".equalsIgnoreCase(reg.getStatus()) && !"UNDER_REVIEW".equalsIgnoreCase(reg.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_ALREADY_PROCESSED);
        }

        boolean isApproved = "APPROVED".equalsIgnoreCase(request.action());

        if (isApproved) {
            // 1. Check Store Slug collision
            if (storeRepository.existsBySlug(reg.getStoreSlug())) {
                throw new BusinessException(UserErrorCode.USR_STORE_SLUG_ALREADY_EXISTS);
            }

            // 1.5 Verify store pickup/warehouse address on admin approval in ENFORCE mode
            VerificationResult approvalVerif = null;
            if (addressVerificationService.currentMode() == AddressVerificationMode.ENFORCE) {
                approvalVerif = addressVerificationService.enforceOrAuditAdminReverification(new AddressVerificationCommand(
                        "STORE",
                        null,
                        reg.getUserId(),
                        "ADMIN_APPROVE",
                        reg.getPickupProvinceCode(),
                        reg.getPickupCity(),
                        reg.getPickupWardCode(),
                        reg.getPickupWard(),
                        reg.getPickupAddress(),
                        reg.getPickupAddressDetail(),
                        reg.getPickupProviderPlaceId(),
                        reg.getPickupLatitude(),
                        reg.getPickupLongitude(),
                        reg.getAddressVerificationStatus(),
                        null
                ));
            }

            // 2. Fetch User & upgrade role to SELLER
            User user = userRepository.findById(reg.getUserId())
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));
            user.setRole(UserRole.SELLER.name());
            if (user.getAlias() == null || user.getAlias().isBlank()) {
                user.setAlias(reg.getStoreName());
            }
            userRepository.save(user);

            // 3. Create Store entity (propagate real verification status without auto-upgrading legacy data)
            String storeVerifStatus = approvalVerif != null
                    ? approvalVerif.status().name()
                    : (reg.getAddressVerificationStatus() != null ? reg.getAddressVerificationStatus() : AddressVerificationStatus.UNVERIFIED.name());

            StoreJpaEntity store = StoreJpaEntity.builder()
                    .sellerId(user.getId())
                    .name(reg.getStoreName())
                    .slug(reg.getStoreSlug())
                    .bio(reg.getStoreBio())
                    .logoUrl(reg.getStoreLogoUrl())
                    .bannerUrl(reg.getStoreBannerUrl())
                    .status("ACTIVE")
                    .pickupAddress(approvalVerif != null && approvalVerif.verifiedStreetAddress() != null
                            ? approvalVerif.verifiedStreetAddress()
                            : reg.getPickupAddress())
                    .pickupCity(approvalVerif != null && approvalVerif.provinceName() != null
                            ? approvalVerif.provinceName()
                            : reg.getPickupCity())
                    .pickupDistrict(reg.getPickupDistrict())
                    .pickupWard(approvalVerif != null && approvalVerif.wardName() != null
                            ? approvalVerif.wardName()
                            : reg.getPickupWard())
                    .pickupProvinceCode(approvalVerif != null ? approvalVerif.provinceCode() : reg.getPickupProvinceCode())
                    .pickupWardCode(approvalVerif != null ? approvalVerif.wardCode() : reg.getPickupWardCode())
                    .ghnProvinceId(approvalVerif != null ? approvalVerif.ghnProvinceId() : reg.getGhnProvinceId())
                    .ghnWardId(approvalVerif != null ? approvalVerif.ghnWardId() : reg.getGhnWardId())
                    .ghnMappingStatus(reg.getGhnMappingStatus() != null ? reg.getGhnMappingStatus() : GhnMappingStatus.UNMAPPED.name())
                    .adminCatalogVersion(reg.getAdminCatalogVersion())
                    .verifiedPickupAddress(reg.getVerifiedPickupAddress())
                    .pickupAddressDetail(reg.getPickupAddressDetail())
                    .pickupFormattedAddress(reg.getPickupFormattedAddress())
                    .pickupLatitude(approvalVerif != null ? approvalVerif.latitude() : reg.getPickupLatitude())
                    .pickupLongitude(approvalVerif != null ? approvalVerif.longitude() : reg.getPickupLongitude())
                    .pickupProviderPlaceId(approvalVerif != null ? approvalVerif.providerPlaceId() : reg.getPickupProviderPlaceId())
                    .addressVerificationStatus(storeVerifStatus)
                    .addressVerificationProvider(approvalVerif != null ? approvalVerif.provider() : reg.getAddressVerificationProvider())
                    .pickupLocationPrecision(reg.getPickupLocationPrecision() != null ? reg.getPickupLocationPrecision() : AddressPrecision.UNKNOWN.name())
                    .spatialVerificationStatus(reg.getSpatialVerificationStatus() != null ? reg.getSpatialVerificationStatus() : SpatialVerificationState.NOT_AVAILABLE.name())
                    .addressVerifiedAt((AddressVerificationStatus.VERIFIED.name().equals(storeVerifStatus)
                            || AddressVerificationStatus.PIN_CONFIRMED.name().equals(storeVerifStatus))
                            ? (approvalVerif != null ? approvalVerif.verifiedAt() : reg.getAddressVerifiedAt())
                            : null)
                    .addressVerificationFailureReason(reg.getAddressVerificationFailureReason())
                    .contactEmail(reg.getContactEmail())
                    .contactPhone(reg.getContactPhone())
                    .build();
            StoreJpaEntity savedStore = storeRepository.save(store);

            // 4. Create SELLER Wallet (Dual-wallet system)
            if (walletRepository.findByUserIdAndType(user.getId(), "SELLER").isEmpty()) {
                WalletJpaEntity sellerWallet = WalletJpaEntity.builder()
                        .userId(user.getId())
                        .storeId(savedStore.getId())
                        .type("SELLER")
                        .currency("VND")
                        .balance(BigDecimal.ZERO)
                        .holdBalance(BigDecimal.ZERO)
                        .status("ACTIVE")
                        .build();
                walletRepository.save(sellerWallet);
                log.info("Created SELLER wallet for user {} and store {}", user.getId(), savedStore.getId());
            }

            // 5. Update Registration status
            reg.setStatus("APPROVED");
            reg.setReviewedBy(adminId);
            reg.setReviewedAt(Instant.now());
            reg.setAdminNote(request.adminNote());
            reg.setRejectionReason(null);
            registrationRepository.save(reg);

            // 6. Transactional Outbox Event
            var event = new SellerRegistrationReviewed(
                    UUID.randomUUID().toString(),
                    "user.seller_registration_reviewed.v1",
                    Instant.now(),
                    MDC.get(TraceIdFilter.MDC_KEY),
                    reg.getId(),
                    reg.getUserId(),
                    savedStore.getId(),
                    savedStore.getName(),
                    true,
                    null,
                    adminId
            );
            eventPublisher.publish("SELLER_REGISTRATION", reg.getId().toString(), "user.seller_registration_reviewed.v1", event);
            log.info("Successfully approved seller registration {} and upgraded user {}", registrationId, user.getId());

        } else {
            // REJECTED branch
            if (request.rejectionReason() == null || request.rejectionReason().isBlank()) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Rejection reason is required");
            }

            reg.setStatus("REJECTED");
            reg.setRejectionReason(request.rejectionReason().trim());
            reg.setAdminNote(request.adminNote());
            reg.setReviewedBy(adminId);
            reg.setReviewedAt(Instant.now());
            registrationRepository.save(reg);

            var event = new SellerRegistrationReviewed(
                    UUID.randomUUID().toString(),
                    "user.seller_registration_reviewed.v1",
                    Instant.now(),
                    MDC.get(TraceIdFilter.MDC_KEY),
                    reg.getId(),
                    reg.getUserId(),
                    null,
                    reg.getStoreName(),
                    false,
                    request.rejectionReason().trim(),
                    adminId
            );
            eventPublisher.publish("SELLER_REGISTRATION", reg.getId().toString(), "user.seller_registration_reviewed.v1", event);
            log.info("Rejected seller registration {} with reason: {}", registrationId, request.rejectionReason());
        }

        return SellerRegistrationResponse.fromEntity(reg);
    }
}

