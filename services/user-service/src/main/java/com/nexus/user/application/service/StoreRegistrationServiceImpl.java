package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.domain.event.SellerRegistrationReviewed;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
public class StoreRegistrationServiceImpl implements StoreRegistrationService {

    private final StoreRegistrationJpaRepository storeRegistrationRepository;
    private final UserJpaRepository userRepository;
    private final UserAddressJpaRepository userAddressRepository;
    private final DomainEventPublisher eventPublisher;
    private final AddressVerificationService addressVerificationService;
    private final WalletJpaRepository walletRepository;
    private final StoreJpaRepository storeRepository;

    @Autowired(required = false)
    private KycMediaUrlValidator kycMediaUrlValidator;

    public StoreRegistrationServiceImpl(
            StoreRegistrationJpaRepository storeRegistrationRepository,
            UserJpaRepository userRepository,
            UserAddressJpaRepository userAddressRepository,
            DomainEventPublisher eventPublisher,
            AddressVerificationService addressVerificationService
    ) {
        this(
                storeRegistrationRepository,
                userRepository,
                userAddressRepository,
                eventPublisher,
                addressVerificationService,
                null,
                null
        );
    }

    @Autowired
    public StoreRegistrationServiceImpl(
            StoreRegistrationJpaRepository storeRegistrationRepository,
            UserJpaRepository userRepository,
            UserAddressJpaRepository userAddressRepository,
            DomainEventPublisher eventPublisher,
            AddressVerificationService addressVerificationService,
            @Autowired(required = false) WalletJpaRepository walletRepository,
            @Autowired(required = false) StoreJpaRepository storeRepository
    ) {
        this.storeRegistrationRepository = storeRegistrationRepository;
        this.userRepository = userRepository;
        this.userAddressRepository = userAddressRepository;
        this.eventPublisher = eventPublisher;
        this.addressVerificationService = addressVerificationService;
        this.walletRepository = walletRepository;
        this.storeRepository = storeRepository;
    }

    private String validateDocumentUrl(String rawUrl, String fieldName) {
        if (kycMediaUrlValidator != null) {
            return kycMediaUrlValidator.validateOptional(rawUrl, fieldName);
        }
        return KycMediaUrlValidator.validateOptional(rawUrl, fieldName, null);
    }

    @Override
    @Transactional
    public StoreRegistrationResponse submitRegistration(UUID userId, StoreRegistrationRequest request) {
        UserJpaEntity user = userRepository.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if ("SELLER".equalsIgnoreCase(user.getRole())) {
            throw new BusinessException(UserErrorCode.USR_STORE_ALREADY_SELLER);
        }

        if (storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")) {
            throw new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_PENDING);
        }

        String cleanStoreName = request.storeName().trim();
        if (storeRegistrationRepository.existsByStoreNameIgnoreCaseAndStatus(cleanStoreName, "APPROVED")) {
            throw new BusinessException(UserErrorCode.USR_STORE_NAME_ALREADY_EXISTS);
        }

        String businessType = request.businessType() != null && !request.businessType().isBlank()
                ? request.businessType().trim().toUpperCase()
                : "INDIVIDUAL";

        VerificationResult verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                "STORE_REGISTRATION",
                null,
                userId,
                "CREATE",
                trimOrNull(request.provinceCode()),
                request.city().trim(),
                trimOrNull(request.wardCode()),
                trimOrNull(request.ward()),
                request.pickupAddress().trim(),
                trimOrNull(request.pickupAddressDetail()),
                trimOrNull(request.providerPlaceId()),
                request.pickupLatitude(),
                request.pickupLongitude(),
                trimOrNull(request.verificationStatus()),
                request.verified(),
                trimOrNull(request.verificationToken()),
                "Vietnam",
                trimOrNull(request.pinConfirmationToken())
        ));

        StoreRegistrationJpaEntity entity = StoreRegistrationJpaEntity.builder()
                .userId(userId)
                .storeName(cleanStoreName)
                .phone(request.phone().trim())
                .email(request.email().trim().toLowerCase())
                .businessType(businessType)
                .identificationNumber(request.identificationNumber().trim())
                .pickupAddress(verification.isVerified() && verification.verifiedStreetAddress() != null
                        ? verification.verifiedStreetAddress()
                        : request.pickupAddress().trim())
                .city(verification.provinceName() != null ? verification.provinceName() : request.city().trim())
                .ward(verification.wardName() != null ? verification.wardName() : (request.ward() != null ? request.ward().trim() : null))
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
                .pickupProviderPlaceId(verification.isAcceptedForWrite() ? verification.providerPlaceId() : trimOrNull(request.providerPlaceId()))
                .addressVerificationStatus(verification.status().name())
                .addressVerificationProvider(verification.provider())
                .pickupLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name())
                .spatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name())
                .addressVerifiedAt(verification.verifiedAt())
                .addressVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null)
                .description(request.description() != null ? request.description().trim() : null)
                .bankName(request.bankName() != null ? request.bankName().trim() : null)
                .bankAccountNumber(request.bankAccountNumber() != null ? request.bankAccountNumber().trim() : null)
                .bankAccountHolder(request.bankAccountHolder() != null ? request.bankAccountHolder().trim() : null)
                .cccdFrontUrl(validateDocumentUrl(request.cccdFrontUrl(), "cccd_front_url"))
                .cccdBackUrl(validateDocumentUrl(request.cccdBackUrl(), "cccd_back_url"))
                .taxDocumentUrl(validateDocumentUrl(request.taxDocumentUrl(), "tax_document_url"))
                .status("PENDING_REVIEW")
                .build();

        StoreRegistrationJpaEntity saved = storeRegistrationRepository.save(entity);
        log.info("Store registration submitted: id={}, userId={}, storeName={}", saved.getId(), userId, cleanStoreName);

        return new StoreRegistrationResponse(
                saved.getId(),
                saved.getStoreName(),
                "PENDING_REVIEW",
                "Hồ sơ mở gian hàng đã được gửi thành công và đang chờ Admin phê duyệt."
        );
    }

    @Override
    @Transactional
    public StoreRegistrationResponse resubmitRegistration(UUID userId, StoreRegistrationRequest request) {
        UserJpaEntity user = userRepository.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if ("SELLER".equalsIgnoreCase(user.getRole())) {
            throw new BusinessException(UserErrorCode.USR_STORE_ALREADY_SELLER);
        }

        if (storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")) {
            throw new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_PENDING);
        }

        String cleanStoreName = request.storeName().trim();
        Optional<StoreRegistrationJpaEntity> latestOpt = storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId);

        VerificationResult verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                "STORE_REGISTRATION",
                latestOpt.map(StoreRegistrationJpaEntity::getId).orElse(null),
                userId,
                "RESUBMIT",
                trimOrNull(request.provinceCode()),
                request.city().trim(),
                trimOrNull(request.wardCode()),
                trimOrNull(request.ward()),
                request.pickupAddress().trim(),
                trimOrNull(request.pickupAddressDetail()),
                trimOrNull(request.providerPlaceId()),
                request.pickupLatitude(),
                request.pickupLongitude(),
                trimOrNull(request.verificationStatus()),
                request.verified(),
                trimOrNull(request.verificationToken()),
                "Vietnam",
                trimOrNull(request.pinConfirmationToken())
        ));

        String effectiveStreet = verification.isVerified() && verification.verifiedStreetAddress() != null
                ? verification.verifiedStreetAddress()
                : request.pickupAddress().trim();
        String effectiveCity = verification.provinceName() != null ? verification.provinceName() : request.city().trim();
        String effectiveWard = verification.wardName() != null ? verification.wardName() : (request.ward() != null ? request.ward().trim() : null);

        StoreRegistrationJpaEntity entityToSave;
        if (latestOpt.isPresent() && "REJECTED".equalsIgnoreCase(latestOpt.get().getStatus())) {
            entityToSave = latestOpt.get();
            entityToSave.setStoreName(cleanStoreName);
            entityToSave.setPhone(request.phone().trim());
            entityToSave.setEmail(request.email().trim().toLowerCase());
            entityToSave.setBusinessType(request.businessType() != null ? request.businessType().trim().toUpperCase() : "INDIVIDUAL");
            entityToSave.setIdentificationNumber(request.identificationNumber().trim());
            entityToSave.setPickupAddress(effectiveStreet);
            entityToSave.setCity(effectiveCity);
            entityToSave.setWard(effectiveWard);
            entityToSave.setPickupProvinceCode(verification.provinceCode());
            entityToSave.setPickupWardCode(verification.wardCode());
            entityToSave.setGhnProvinceId(verification.ghnProvinceId());
            entityToSave.setGhnWardId(verification.ghnWardId());
            entityToSave.setGhnMappingStatus(verification.ghnMappingStatus() != null ? verification.ghnMappingStatus().name() : GhnMappingStatus.UNMAPPED.name());
            entityToSave.setAdminCatalogVersion(verification.catalogVersion());
            entityToSave.setVerifiedPickupAddress(verification.isVerified() ? verification.verifiedStreetAddress() : null);
            entityToSave.setPickupAddressDetail(trimOrNull(request.pickupAddressDetail()));
            entityToSave.setPickupFormattedAddress(verification.formattedAddress());
            entityToSave.setPickupLatitude(verification.isAcceptedForWrite() ? verification.latitude() : request.pickupLatitude());
            entityToSave.setPickupLongitude(verification.isAcceptedForWrite() ? verification.longitude() : request.pickupLongitude());
            entityToSave.setPickupProviderPlaceId(verification.isAcceptedForWrite() ? verification.providerPlaceId() : trimOrNull(request.providerPlaceId()));
            entityToSave.setAddressVerificationStatus(verification.status().name());
            entityToSave.setAddressVerificationProvider(verification.provider());
            entityToSave.setPickupLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name());
            entityToSave.setSpatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name());
            entityToSave.setAddressVerifiedAt(verification.verifiedAt());
            entityToSave.setAddressVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null);
            entityToSave.setDescription(request.description() != null ? request.description().trim() : null);
            entityToSave.setBankName(request.bankName() != null ? request.bankName().trim() : null);
            entityToSave.setBankAccountNumber(request.bankAccountNumber() != null ? request.bankAccountNumber().trim() : null);
            entityToSave.setBankAccountHolder(request.bankAccountHolder() != null ? request.bankAccountHolder().trim() : null);
            entityToSave.setCccdFrontUrl(validateDocumentUrl(request.cccdFrontUrl(), "cccd_front_url"));
            entityToSave.setCccdBackUrl(validateDocumentUrl(request.cccdBackUrl(), "cccd_back_url"));
            entityToSave.setTaxDocumentUrl(validateDocumentUrl(request.taxDocumentUrl(), "tax_document_url"));
            entityToSave.setStatus("PENDING_REVIEW");
            entityToSave.setRejectionReason(null);
            entityToSave.setReviewedBy(null);
            entityToSave.setReviewedAt(null);
        } else {
            entityToSave = StoreRegistrationJpaEntity.builder()
                    .userId(userId)
                    .storeName(cleanStoreName)
                    .phone(request.phone().trim())
                    .email(request.email().trim().toLowerCase())
                    .businessType(request.businessType() != null ? request.businessType().trim().toUpperCase() : "INDIVIDUAL")
                    .identificationNumber(request.identificationNumber().trim())
                    .pickupAddress(effectiveStreet)
                    .city(effectiveCity)
                    .ward(effectiveWard)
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
                    .pickupProviderPlaceId(verification.isAcceptedForWrite() ? verification.providerPlaceId() : trimOrNull(request.providerPlaceId()))
                    .addressVerificationStatus(verification.status().name())
                    .addressVerificationProvider(verification.provider())
                    .pickupLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name())
                    .spatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name())
                    .addressVerifiedAt(verification.verifiedAt())
                    .addressVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null)
                    .description(request.description() != null ? request.description().trim() : null)
                    .bankName(request.bankName() != null ? request.bankName().trim() : null)
                    .bankAccountNumber(request.bankAccountNumber() != null ? request.bankAccountNumber().trim() : null)
                    .bankAccountHolder(request.bankAccountHolder() != null ? request.bankAccountHolder().trim() : null)
                    .cccdFrontUrl(validateDocumentUrl(request.cccdFrontUrl(), "cccd_front_url"))
                    .cccdBackUrl(validateDocumentUrl(request.cccdBackUrl(), "cccd_back_url"))
                    .taxDocumentUrl(validateDocumentUrl(request.taxDocumentUrl(), "tax_document_url"))
                    .status("PENDING_REVIEW")
                    .build();
        }

        StoreRegistrationJpaEntity saved = storeRegistrationRepository.save(entityToSave);
        log.info("Store registration resubmitted: id={}, userId={}, storeName={}", saved.getId(), userId, cleanStoreName);

        return new StoreRegistrationResponse(
                saved.getId(),
                saved.getStoreName(),
                "PENDING_REVIEW",
                "Hồ sơ mở gian hàng đã được nộp lại thành công và đang chờ Admin phê duyệt."
        );
    }

    @Override
    @Transactional(readOnly = true)
    public StoreRegistrationStatusResponse getRegistrationStatus(UUID userId) {
        UserJpaEntity user = userRepository.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        Optional<StoreRegistrationJpaEntity> latestOpt = storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId);

        if ("SELLER".equalsIgnoreCase(user.getRole())) {
            return new StoreRegistrationStatusResponse(
                    true,
                    "APPROVED",
                    latestOpt.map(StoreRegistrationJpaEntity::getId).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getStoreName).orElse(user.getAlias() != null ? user.getAlias() : user.getFullName()),
                    latestOpt.map(StoreRegistrationJpaEntity::getPhone).orElse(user.getPhone()),
                    latestOpt.map(StoreRegistrationJpaEntity::getEmail).orElse(user.getEmail()),
                    latestOpt.map(StoreRegistrationJpaEntity::getBusinessType).orElse("INDIVIDUAL"),
                    latestOpt.map(StoreRegistrationJpaEntity::getIdentificationNumber).orElse(user.getIdentificationNumber()),
                    latestOpt.map(StoreRegistrationJpaEntity::getPickupAddress).orElse(user.getAddress()),
                    latestOpt.map(StoreRegistrationJpaEntity::getCity).orElse(""),
                    latestOpt.map(StoreRegistrationJpaEntity::getWard).orElse(""),
                    latestOpt.map(StoreRegistrationJpaEntity::getDescription).orElse(user.getBio()),
                    latestOpt.map(StoreRegistrationJpaEntity::getBankName).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getBankAccountNumber).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getBankAccountHolder).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getCccdFrontUrl).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getCccdBackUrl).orElse(null),
                    latestOpt.map(StoreRegistrationJpaEntity::getTaxDocumentUrl).orElse(null),
                    null,
                    latestOpt.map(StoreRegistrationJpaEntity::getCreatedAt).orElse(user.getCreatedAt()),
                    latestOpt.map(StoreRegistrationJpaEntity::getReviewedAt).orElse(user.getUpdatedAt())
            );
        }

        if (latestOpt.isEmpty()) {
            return new StoreRegistrationStatusResponse(
                    false,
                    "NONE",
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
            );
        }

        StoreRegistrationJpaEntity reg = latestOpt.get();
        return new StoreRegistrationStatusResponse(
                true,
                reg.getStatus(),
                reg.getId(),
                reg.getStoreName(),
                reg.getPhone(),
                reg.getEmail(),
                reg.getBusinessType(),
                reg.getIdentificationNumber(),
                reg.getPickupAddress(),
                reg.getCity(),
                reg.getWard(),
                reg.getPickupProvinceCode(),
                reg.getPickupWardCode(),
                reg.getGhnProvinceId(),
                reg.getGhnWardId(),
                reg.getGhnMappingStatus(),
                reg.getVerifiedPickupAddress(),
                reg.getPickupAddressDetail(),
                reg.getAddressVerificationStatus(),
                reg.getPickupLocationPrecision(),
                reg.getSpatialVerificationStatus(),
                reg.getAddressVerifiedAt(),
                reg.getAddressVerificationFailureReason(),
                reg.getDescription(),
                reg.getBankName(),
                reg.getBankAccountNumber(),
                reg.getBankAccountHolder(),
                reg.getCccdFrontUrl(),
                reg.getCccdBackUrl(),
                reg.getTaxDocumentUrl(),
                reg.getRejectionReason(),
                reg.getCreatedAt(),
                reg.getReviewedAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AdminStoreRegistrationPageResponse listRegistrations(String keyword, String status, int page, int limit) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, limit);
        Pageable pageable = PageRequest.of(pageIndex, pageSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        String filterStatus = status != null && !status.isBlank() ? status.trim().toUpperCase() : null;
        Page<StoreRegistrationJpaEntity> pageResult = storeRegistrationRepository.searchRegistrations(keyword, filterStatus, pageable);

        List<UUID> userIds = pageResult.getContent().stream()
                .map(StoreRegistrationJpaEntity::getUserId)
                .distinct()
                .toList();

        Map<UUID, UserJpaEntity> userMap = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(UserJpaEntity::getId, Function.identity()));

        List<AdminStoreRegistrationSummaryDto> items = pageResult.getContent().stream().map(reg -> {
            UserJpaEntity applicant = userMap.get(reg.getUserId());
            String applicantName = "N/A";
            if (applicant != null) {
                if (applicant.getFullName() != null && !applicant.getFullName().isBlank()) {
                    applicantName = applicant.getFullName();
                } else if (applicant.getAlias() != null && !applicant.getAlias().isBlank()) {
                    applicantName = applicant.getAlias();
                } else if (applicant.getEmail() != null) {
                    applicantName = applicant.getEmail().split("@")[0];
                }
            } else if (reg.getEmail() != null && !reg.getEmail().isBlank()) {
                applicantName = reg.getEmail().split("@")[0];
            }

            String applicantEmail = applicant != null && applicant.getEmail() != null && !applicant.getEmail().isBlank()
                    ? applicant.getEmail()
                    : reg.getEmail();
            String applicantPhone = reg.getPhone() != null && !reg.getPhone().isBlank()
                    ? reg.getPhone()
                    : (applicant != null && applicant.getPhone() != null ? applicant.getPhone() : "");

            return new AdminStoreRegistrationSummaryDto(
                    reg.getId(),
                    reg.getUserId(),
                    applicantName,
                    applicantEmail,
                    applicantPhone,
                    reg.getStoreName(),
                    reg.getBusinessType(),
                    reg.getIdentificationNumber(),
                    reg.getCity(),
                    reg.getStatus(),
                    reg.getCreatedAt(),
                    reg.getReviewedAt()
            );
        }).toList();

        long pendingCount = storeRegistrationRepository.countByStatus("PENDING_REVIEW");
        long approvedCount = storeRegistrationRepository.countByStatus("APPROVED");
        long rejectedCount = storeRegistrationRepository.countByStatus("REJECTED");

        return new AdminStoreRegistrationPageResponse(
                items,
                pageResult.getTotalElements(),
                pageResult.getTotalPages(),
                page,
                pendingCount,
                approvedCount,
                rejectedCount
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AdminStoreRegistrationDetailResponse getRegistrationDetail(UUID registrationId) {
        StoreRegistrationJpaEntity reg = storeRegistrationRepository.findById(registrationId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_NOT_FOUND));

        UserJpaEntity applicant = userRepository.findByIdAndDeletedAtIsNull(reg.getUserId()).orElse(null);
        UserJpaEntity reviewer = reg.getReviewedBy() != null ? userRepository.findById(reg.getReviewedBy()).orElse(null) : null;

        String applicantName = "N/A";
        if (applicant != null) {
            if (applicant.getFullName() != null && !applicant.getFullName().isBlank()) {
                applicantName = applicant.getFullName();
            } else if (applicant.getAlias() != null && !applicant.getAlias().isBlank()) {
                applicantName = applicant.getAlias();
            } else if (applicant.getEmail() != null) {
                applicantName = applicant.getEmail().split("@")[0];
            }
        } else if (reg.getEmail() != null && !reg.getEmail().isBlank()) {
            applicantName = reg.getEmail().split("@")[0];
        }

        String reviewerName = reviewer != null
                ? (reviewer.getFullName() != null && !reviewer.getFullName().isBlank() ? reviewer.getFullName() : reviewer.getAlias())
                : null;

        return new AdminStoreRegistrationDetailResponse(
                reg.getId(),
                reg.getUserId(),
                applicantName,
                applicant != null && applicant.getEmail() != null ? applicant.getEmail() : reg.getEmail(),
                reg.getPhone() != null && !reg.getPhone().isBlank() ? reg.getPhone() : (applicant != null ? applicant.getPhone() : ""),
                reg.getStoreName(),
                reg.getPhone(),
                reg.getEmail(),
                reg.getBusinessType(),
                reg.getIdentificationNumber(),
                reg.getPickupAddress(),
                reg.getCity(),
                reg.getWard(),
                reg.getDescription(),
                reg.getBankName(),
                reg.getBankAccountNumber(),
                reg.getBankAccountHolder(),
                reg.getCccdFrontUrl(),
                reg.getCccdBackUrl(),
                reg.getTaxDocumentUrl(),
                reg.getStatus(),
                reg.getRejectionReason(),
                reg.getReviewedBy(),
                reviewerName,
                reg.getReviewedAt(),
                reg.getCreatedAt(),
                reg.getUpdatedAt()
        );
    }

    @Override
    @Transactional
    public StoreRegistrationResponse approveRegistration(UUID adminId, UUID registrationId) {
        StoreRegistrationJpaEntity reg = storeRegistrationRepository.findById(registrationId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_NOT_FOUND));

        if (!"PENDING_REVIEW".equalsIgnoreCase(reg.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_ALREADY_PROCESSED);
        }

        VerificationResult approvedVerification = null;
        if (addressVerificationService.currentMode() == AddressVerificationMode.ENFORCE) {
            approvedVerification = addressVerificationService.enforceOrAuditAdminReverification(new AddressVerificationCommand(
                    "STORE_REGISTRATION",
                    reg.getId(),
                    reg.getUserId(),
                    "ADMIN_APPROVE",
                    reg.getPickupProvinceCode(),
                    reg.getCity(),
                    reg.getPickupWardCode(),
                    reg.getWard(),
                    reg.getPickupAddress(),
                    reg.getPickupAddressDetail(),
                    reg.getPickupProviderPlaceId(),
                    reg.getPickupLatitude(),
                    reg.getPickupLongitude(),
                    reg.getAddressVerificationStatus(),
                    null
            ));
        }

        reg.setStatus("APPROVED");
        reg.setReviewedBy(adminId);
        reg.setReviewedAt(Instant.now());
        storeRegistrationRepository.save(reg);

        UserJpaEntity user = userRepository.findByIdAndDeletedAtIsNull(reg.getUserId())
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        user.setRole("SELLER");
        if (user.getAlias() == null || user.getAlias().isBlank()) {
            user.setAlias(reg.getStoreName());
        }
        user.setIdentificationNumber(reg.getIdentificationNumber());
        if (reg.getDescription() != null && !reg.getDescription().isBlank()) {
            user.setBio(reg.getDescription());
        }
        userRepository.save(user);

        // Tính trạng thái xác minh địa chỉ dùng chung cho cả Store và địa chỉ kho hàng
        String verifStatus = approvedVerification != null
                ? approvedVerification.status().name()
                : (reg.getAddressVerificationStatus() != null ? reg.getAddressVerificationStatus() : AddressVerificationStatus.UNVERIFIED.name());
        Instant verifiedAt = (AddressVerificationStatus.VERIFIED.name().equals(verifStatus)
                || AddressVerificationStatus.PIN_CONFIRMED.name().equals(verifStatus))
                ? (approvedVerification != null ? approvedVerification.verifiedAt() : reg.getAddressVerifiedAt())
                : null;
        String resolvedProvinceCode = approvedVerification != null ? approvedVerification.provinceCode() : reg.getPickupProvinceCode();
        String resolvedWardCode = approvedVerification != null ? approvedVerification.wardCode() : reg.getPickupWardCode();
        Long resolvedGhnProvinceId = approvedVerification != null ? approvedVerification.ghnProvinceId() : reg.getGhnProvinceId();
        Long resolvedGhnWardId = approvedVerification != null ? approvedVerification.ghnWardId() : reg.getGhnWardId();
        String resolvedGhnMappingStatus = reg.getGhnMappingStatus() != null ? reg.getGhnMappingStatus() : GhnMappingStatus.UNMAPPED.name();
        BigDecimal resolvedLatitude = approvedVerification != null ? approvedVerification.latitude() : reg.getPickupLatitude();
        BigDecimal resolvedLongitude = approvedVerification != null ? approvedVerification.longitude() : reg.getPickupLongitude();
        String resolvedPlaceId = approvedVerification != null ? approvedVerification.providerPlaceId() : reg.getPickupProviderPlaceId();
        String resolvedVerifProvider = approvedVerification != null ? approvedVerification.provider() : reg.getAddressVerificationProvider();
        String resolvedPrecision = reg.getPickupLocationPrecision() != null ? reg.getPickupLocationPrecision() : AddressPrecision.UNKNOWN.name();
        String resolvedSpatialStatus = reg.getSpatialVerificationStatus() != null ? reg.getSpatialVerificationStatus() : SpatialVerificationState.NOT_AVAILABLE.name();

        // Tự động tạo hoặc kích hoạt gian hàng (stores) ngay khi Admin duyệt đơn mở shop
        UUID resolvedStoreId = null;
        if (storeRepository != null) {
            Optional<StoreJpaEntity> existingStoreOpt = storeRepository.findBySellerId(user.getId());
            if (existingStoreOpt.isPresent()) {
                StoreJpaEntity existingStore = existingStoreOpt.get();
                existingStore.setStatus("ACTIVE");
                if (existingStore.getName() == null || existingStore.getName().isBlank()) {
                    existingStore.setName(reg.getStoreName());
                }
                StoreJpaEntity savedExisting = storeRepository.save(existingStore);
                resolvedStoreId = savedExisting != null ? savedExisting.getId() : existingStore.getId();
            } else {
                String safePickupAddr = (reg.getPickupAddress() != null && !reg.getPickupAddress().isBlank())
                        ? reg.getPickupAddress().trim()
                        : "TP. Hồ Chí Minh";
                String safePickupCity = (reg.getCity() != null && !reg.getCity().isBlank())
                        ? reg.getCity().trim()
                        : "Thành phố Hồ Chí Minh";
                StoreJpaEntity newStore = StoreJpaEntity.builder()
                        .sellerId(user.getId())
                        .name(reg.getStoreName())
                        .slug(generateUniqueStoreSlug(reg.getStoreName(), user.getId()))
                        .bio(reg.getDescription())
                        .logoUrl(user.getAvatarUrl())
                        .contactEmail(reg.getEmail())
                        .contactPhone(reg.getPhone())
                        .pickupAddress(safePickupAddr)
                        .pickupWard(reg.getWard())
                        .pickupCity(safePickupCity)
                        .pickupProvinceCode(resolvedProvinceCode)
                        .pickupWardCode(resolvedWardCode)
                        .ghnProvinceId(resolvedGhnProvinceId)
                        .ghnWardId(resolvedGhnWardId)
                        .ghnMappingStatus(resolvedGhnMappingStatus)
                        .adminCatalogVersion(reg.getAdminCatalogVersion())
                        .verifiedPickupAddress(reg.getVerifiedPickupAddress())
                        .pickupAddressDetail(reg.getPickupAddressDetail())
                        .pickupFormattedAddress(reg.getPickupFormattedAddress())
                        .pickupLatitude(resolvedLatitude)
                        .pickupLongitude(resolvedLongitude)
                        .pickupProviderPlaceId(resolvedPlaceId)
                        .addressVerificationStatus(verifStatus)
                        .addressVerificationProvider(resolvedVerifProvider)
                        .pickupLocationPrecision(resolvedPrecision)
                        .spatialVerificationStatus(resolvedSpatialStatus)
                        .addressVerifiedAt(verifiedAt)
                        .addressVerificationFailureReason(reg.getAddressVerificationFailureReason())
                        .status("ACTIVE")
                        .rating(BigDecimal.valueOf(5.00))
                        .totalSales(0)
                        .build();
                StoreJpaEntity savedStore = storeRepository.save(newStore);
                resolvedStoreId = savedStore != null ? savedStore.getId() : newStore.getId();
                log.info("Auto-created ACTIVE store {} for user {} on store registration approval {}",
                        resolvedStoreId, user.getId(), reg.getId());
            }
        }

        // Tự động khởi tạo Ví SELLER (0 VND) ngay khi Admin duyệt KYC gian hàng
        if (walletRepository != null && walletRepository.findByUserIdAndType(user.getId(), "SELLER").isEmpty()) {
            WalletJpaEntity sellerWallet = WalletJpaEntity.builder()
                    .userId(user.getId())
                    .storeId(resolvedStoreId)
                    .type("SELLER")
                    .currency("VND")
                    .balance(BigDecimal.ZERO)
                    .holdBalance(BigDecimal.ZERO)
                    .status("ACTIVE")
                    .build();
            walletRepository.save(sellerWallet);
            log.info("Auto-created SELLER wallet for user {} on store registration approval {}", user.getId(), reg.getId());
        }

        // Tạo địa chỉ kho hàng mặc định với đầy đủ verification metadata (không tự nâng cấp legacy thành VERIFIED)
        String fullAddr = (reg.getPickupAddressDetail() != null && !reg.getPickupAddressDetail().isBlank() ? reg.getPickupAddressDetail() + ", " : "") +
                reg.getPickupAddress() + ", " +
                (reg.getWard() != null && !reg.getWard().isBlank() ? reg.getWard() + ", " : "") +
                reg.getCity();

        UserAddressJpaEntity warehouseAddress = UserAddressJpaEntity.builder()
                .userId(user.getId())
                .addressType("PICKUP")
                .label("Kho hàng / Địa chỉ lấy hàng")
                .recipientName(reg.getStoreName())
                .phoneNumber(reg.getPhone())
                .province(reg.getCity())
                .ward(reg.getWard() != null ? reg.getWard() : "")
                .provinceCode(resolvedProvinceCode)
                .wardCode(resolvedWardCode)
                .ghnProvinceId(resolvedGhnProvinceId)
                .ghnWardId(resolvedGhnWardId)
                .ghnMappingStatus(resolvedGhnMappingStatus)
                .adminCatalogVersion(reg.getAdminCatalogVersion())
                .streetAddress(reg.getPickupAddress())
                .verifiedStreetAddress(reg.getVerifiedPickupAddress())
                .addressDetail(reg.getPickupAddressDetail())
                .formattedAddress(reg.getPickupFormattedAddress())
                .fullAddress(fullAddr)
                .country("Vietnam")
                .latitude(resolvedLatitude)
                .longitude(resolvedLongitude)
                .providerPlaceId(resolvedPlaceId)
                .verificationStatus(verifStatus)
                .verificationProvider(resolvedVerifProvider)
                .locationPrecision(resolvedPrecision)
                .spatialVerificationStatus(resolvedSpatialStatus)
                .verifiedAt(verifiedAt)
                .verificationFailureReason(reg.getAddressVerificationFailureReason())
                .build();
        try {
            userAddressRepository.save(warehouseAddress);
        } catch (Exception e) {
            if (addressVerificationService.currentMode() == AddressVerificationMode.ENFORCE) {
                throw e;
            }
            log.warn("Non-critical (SHADOW): could not create default warehouse address for user {}: {}", user.getId(), e.getMessage());
        }

        log.info("Store registration APPROVED: regId={}, userId={}, storeName={}, reviewedBy={}",
                reg.getId(), user.getId(), reg.getStoreName(), adminId);

        if (eventPublisher != null) {
            var event = new SellerRegistrationReviewed(
                    UUID.randomUUID().toString(),
                    "STORE_APPROVED",
                    Instant.now(),
                    MDC.get(TraceIdFilter.MDC_KEY),
                    reg.getId(),
                    reg.getUserId(),
                    resolvedStoreId,
                    reg.getStoreName(),
                    true,
                    null,
                    adminId
            );
            eventPublisher.publish("STORE_REGISTRATION", reg.getId().toString(), "STORE_APPROVED", event);
        }

        return new StoreRegistrationResponse(
                reg.getId(),
                reg.getStoreName(),
                "APPROVED",
                "Gian hàng đã được phê duyệt thành công. Tài khoản người dùng đã được nâng cấp thành Seller."
        );
    }

    @Override
    @Transactional
    public StoreRegistrationResponse rejectRegistration(UUID adminId, UUID registrationId, String reason) {
        if (reason == null || reason.trim().isBlank()) {
            throw new BusinessException(UserErrorCode.USR_STORE_REJECTION_REASON_REQUIRED);
        }

        StoreRegistrationJpaEntity reg = storeRegistrationRepository.findById(registrationId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_NOT_FOUND));

        if (!"PENDING_REVIEW".equalsIgnoreCase(reg.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_STORE_REGISTRATION_ALREADY_PROCESSED);
        }

        reg.setStatus("REJECTED");
        reg.setRejectionReason(reason.trim());
        reg.setReviewedBy(adminId);
        reg.setReviewedAt(Instant.now());
        storeRegistrationRepository.save(reg);

        log.info("Store registration REJECTED: regId={}, userId={}, storeName={}, reason={}",
                reg.getId(), reg.getUserId(), reg.getStoreName(), reason.trim());

        if (eventPublisher != null) {
            var event = new SellerRegistrationReviewed(
                    UUID.randomUUID().toString(),
                    "STORE_REJECTED",
                    Instant.now(),
                    MDC.get(TraceIdFilter.MDC_KEY),
                    reg.getId(),
                    reg.getUserId(),
                    null,
                    reg.getStoreName(),
                    false,
                    reason.trim(),
                    adminId
            );
            eventPublisher.publish("STORE_REGISTRATION", reg.getId().toString(), "STORE_REJECTED", event);
        }

        return new StoreRegistrationResponse(
                reg.getId(),
                reg.getStoreName(),
                "REJECTED",
                "Hồ sơ mở gian hàng đã bị từ chối."
        );
    }

    private String generateUniqueStoreSlug(String storeName, UUID userId) {
        String raw = storeName != null ? storeName : "store";
        String normalized = Normalizer.normalize(raw, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        String base = normalized.isEmpty() ? "store" : normalized;
        if (base.length() > 120) {
            base = base.substring(0, 120).replaceAll("-+$", "");
        }
        if (storeRepository == null || !storeRepository.existsBySlug(base)) {
            return base;
        }
        String suffix = userId != null
                ? userId.toString().replace("-", "").substring(0, 8)
                : UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String candidate = base + "-" + suffix;
        if (!storeRepository.existsBySlug(candidate)) {
            return candidate;
        }
        return base + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 6);
    }

    private static String trimOrNull(String val) {
        return (val != null && !val.isBlank()) ? val.trim() : null;
    }
}

