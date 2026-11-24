package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class AddressVerificationServiceImpl implements AddressVerificationService {

    private final AddressVerificationProperties properties;
    private final AddressSuggestionProvider suggestionProvider;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final SpatialBoundaryChecker spatialBoundaryChecker;
    private final AddressVerificationAuditLogJpaRepository auditLogRepository;
    private final AddressVerificationTokenService tokenService;
    private final AddressTokenReplayGuard replayGuard;

    public AddressVerificationServiceImpl(
            AddressVerificationProperties properties,
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            SpatialBoundaryChecker spatialBoundaryChecker,
            AddressVerificationAuditLogJpaRepository auditLogRepository
    ) {
        this(
                properties,
                suggestionProvider,
                divisionCatalog,
                spatialBoundaryChecker,
                auditLogRepository,
                new AddressVerificationTokenService(properties),
                AddressTokenReplayGuard.inMemoryForUnitTest(properties, Clock.systemUTC())
        );
    }

    @Autowired
    public AddressVerificationServiceImpl(
            AddressVerificationProperties properties,
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            SpatialBoundaryChecker spatialBoundaryChecker,
            @Autowired(required = false) AddressVerificationAuditLogJpaRepository auditLogRepository,
            @Autowired(required = false) AddressVerificationTokenService tokenService,
            @Autowired(required = false) AddressTokenReplayGuard replayGuard
    ) {
        this.properties = properties;
        this.suggestionProvider = suggestionProvider;
        this.divisionCatalog = divisionCatalog;
        this.spatialBoundaryChecker = spatialBoundaryChecker;
        this.auditLogRepository = auditLogRepository;
        this.tokenService = tokenService != null ? tokenService : new AddressVerificationTokenService(properties);
        this.replayGuard = replayGuard != null
                ? replayGuard
                : AddressTokenReplayGuard.inMemoryForUnitTest(properties, Clock.systemUTC());
    }

    @Override
    public AddressVerificationMode currentMode() {
        return properties.getMode() != null ? properties.getMode() : AddressVerificationMode.SHADOW;
    }

    @Override
    public boolean isRolloutReadyForEnforce() {
        return divisionCatalog.isAuthoritative()
                && suggestionProvider.isAvailable()
                && suggestionProvider.isAuthoritative()
                && (!properties.isRequirePolygonBoundary() || spatialBoundaryChecker.isAvailable());
    }

    @Override
    public VerificationResult verify(AddressVerificationCommand command) {
        return verifyInternal(command, false);
    }

    private VerificationResult verifyInternal(AddressVerificationCommand command, boolean allowSystemAdminReverify) {
        String catalogVersion = divisionCatalog.metadata().version();

        // 1. Client can never self-certify VERIFIED
        if ("VERIFIED".equalsIgnoreCase(trimOrNull(command.clientVerificationStatus()))
                || Boolean.TRUE.equals(command.clientVerifiedFlag())) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Client cannot set verificationStatus=VERIFIED directly"
            );
        }

        // 1b. Reject addressDetail smuggling / location-critical destination overrides
        AddressDetailPolicy.Assessment detailAssessment = AddressDetailPolicy.assess(command.addressDetail());
        if (!detailAssessment.isSafeOrEmpty()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    detailAssessment.rejectionReason()
            );
        }

        // 1c. Ensure country belongs to supported Vietnam catalog
        String normalizedCountry = AddressNormalizationUtils.normalizeCountry(command.country());
        if (!"vietnam".equals(normalizedCountry)) {
            return unverified(
                    catalogVersion,
                    command.provinceCode(),
                    command.provinceName(),
                    command.wardCode(),
                    command.wardName(),
                    null,
                    null,
                    GhnMappingStatus.UNMAPPED,
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    command.providerPlaceId(),
                    null,
                    null,
                    AddressFailureReason.PROVINCE_MISMATCH,
                    "Only Vietnam addresses can be verified against the unified 2-level catalog"
            );
        }

        // 2. Resolve 2-level unified administrative division without silent mutation
        String provinceInput = firstNonBlank(command.provinceCode(), command.provinceName());
        Optional<AdminProvince> provinceOpt = divisionCatalog.findProvince(provinceInput);
        if (provinceOpt.isEmpty() || !provinceNameAgrees(provinceOpt.get(), command.provinceName())) {
            return unverified(
                    catalogVersion,
                    null,
                    command.provinceName(),
                    null,
                    command.wardName(),
                    null,
                    null,
                    GhnMappingStatus.UNMAPPED,
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    null,
                    null,
                    null,
                    AddressFailureReason.PROVINCE_MISMATCH,
                    provinceOpt.isEmpty()
                            ? "Province / City is not recognized in unified 2-level administrative catalog"
                            : "Provided province name conflicts with selected administrative province code"
            );
        }
        AdminProvince province = provinceOpt.get();

        String wardInput = firstNonBlank(command.wardCode(), command.wardName());
        Optional<AdminWard> wardOpt = divisionCatalog.findWard(province.code(), wardInput);
        if (wardOpt.isEmpty() || !wardNameAgrees(wardOpt.get(), command.wardName())) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    null,
                    command.wardName(),
                    province.ghnProvinceId(),
                    null,
                    province.ghnMappingStatus(),
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    null,
                    null,
                    null,
                    AddressFailureReason.OUT_OF_WARD,
                    wardOpt.isEmpty()
                            ? "Ward / Commune does not belong to " + province.name()
                            : "Provided ward name conflicts with selected administrative ward code"
            );
        }
        AdminWard ward = wardOpt.get();
        GhnMappingStatus combinedGhnStatus = resolveCombinedGhnStatus(province, ward);

        // 3. Require authoritative catalog & placeId suggestion from provider
        String placeId = trimOrNull(command.providerPlaceId());
        if (placeId == null) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    null,
                    null,
                    null,
                    AddressFailureReason.SUGGESTION_REQUIRED,
                    "Please select an address suggestion before saving"
            );
        }

        // 4. Authoritative catalog & provider availability check (fail-closed in ENFORCE, no fallback certification)
        if (!divisionCatalog.isAuthoritative() || !suggestionProvider.isAvailable() || !suggestionProvider.isAuthoritative()) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    placeId,
                    null,
                    null,
                    AddressFailureReason.PROVIDER_UNAVAILABLE,
                    !divisionCatalog.isAuthoritative()
                            ? "Authoritative administrative division catalog is unavailable"
                            : "Authoritative address verification provider is unavailable"
            );
        }

        Optional<PlaceDetailResult> detailOpt;
        try {
            detailOpt = suggestionProvider.getPlaceDetail(placeId, province.code(), ward.code());
        } catch (BusinessException ex) {
            if (ex.getErrorCode() == UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE
                    || ex.getErrorCode() == UserErrorCode.USR_ADDRESS_RATE_LIMITED) {
                return unverified(
                        catalogVersion,
                        province.code(),
                        province.name(),
                        ward.code(),
                        ward.name(),
                        province.ghnProvinceId(),
                        ward.ghnWardId(),
                        combinedGhnStatus,
                        AddressPrecision.UNKNOWN,
                        SpatialVerificationState.NOT_AVAILABLE,
                        suggestionProvider.providerName(),
                        placeId,
                        null,
                        null,
                        AddressFailureReason.PROVIDER_UNAVAILABLE,
                        ex.getMessage()
                );
            }
            throw ex;
        }

        if (detailOpt.isEmpty()) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    AddressPrecision.UNKNOWN,
                    SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(),
                    placeId,
                    null,
                    null,
                    AddressFailureReason.NOT_FOUND,
                    "Không tìm thấy hoặc chưa thể xác minh địa chỉ này"
            );
        }

        PlaceDetailResult detail = detailOpt.get();
        AddressPrecision precision = detail.precision() != null ? detail.precision() : AddressPrecision.UNKNOWN;
        String verifiedStreet = trimOrNull(detail.streetAddress());

        // 5. Reject curated / non-authoritative / low-precision / house-numberless / streetless locations
        if (!detail.authoritative()
                || !precision.isAcceptableForVerification()
                || !detail.hasStreetNumber()
                || verifiedStreet == null
                || detail.latitude() == null
                || detail.longitude() == null) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    SpatialVerificationState.NOT_AVAILABLE,
                    detail.provider(),
                    detail.placeId(),
                    verifiedStreet,
                    detail.formattedAddress(),
                    AddressFailureReason.LOW_PRECISION,
                    "Address precision (" + precision + ") or premise street/number evidence is insufficient; exact house/building location required"
            );
        }

        // 6. Anti-tampering on client coordinates when provided alongside placeId
        if (command.clientLatitude() != null || command.clientLongitude() != null) {
            if (command.clientLatitude() == null || command.clientLongitude() == null) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                        "Partial client coordinates rejected"
                );
            }
            double latDiff = command.clientLatitude().subtract(detail.latitude()).abs().doubleValue();
            double lngDiff = command.clientLongitude().subtract(detail.longitude()).abs().doubleValue();
            double tol = properties.getCoordinateToleranceDegrees();
            if (latDiff > tol || lngDiff > tol) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                        "Submitted coordinates do not match authoritative provider coordinates for placeId"
                );
            }
        }

        // 7. Province containment / component check
        if (!matchesProvince(province, detail)) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(),
                    detail.placeId(),
                    detail.streetAddress(),
                    detail.formattedAddress(),
                    AddressFailureReason.PROVINCE_MISMATCH,
                    "Resolved location belongs to '" + detail.provinceName() + "', outside '" + province.name() + "'"
            );
        }

        // 8. Ward containment / component check
        if (!matchesWard(ward, detail)) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(),
                    detail.placeId(),
                    detail.streetAddress(),
                    detail.formattedAddress(),
                    AddressFailureReason.OUT_OF_WARD,
                    "Resolved location belongs to '" + detail.wardName() + "', outside '" + ward.name() + "'"
            );
        }

        // 9. Ensure streetAddress is present and wasn't rewritten manually after selecting suggestion
        String submittedStreet = trimOrNull(command.streetAddress());
        if (submittedStreet == null
                || !AddressNormalizationUtils.normalizeStreetText(submittedStreet)
                        .equals(AddressNormalizationUtils.normalizeStreetText(verifiedStreet))) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    SpatialVerificationState.NOT_AVAILABLE,
                    detail.provider(),
                    detail.placeId(),
                    verifiedStreet,
                    detail.formattedAddress(),
                    AddressFailureReason.SUGGESTION_REQUIRED,
                    "Street address must match the selected verified place suggestion; use addressDetail for unit/floor info"
            );
        }

        // 10. Authoritative spatial polygon check (Phase B3 will wire PostGIS ST_Covers; UNAVAILABLE reports NOT_AVAILABLE)
        SpatialVerificationState spatialState = spatialBoundaryChecker.isAvailable()
                ? spatialBoundaryChecker.verifyContainment(province.code(), ward.code(), detail.latitude(), detail.longitude())
                : SpatialVerificationState.NOT_AVAILABLE;

        if (spatialState == SpatialVerificationState.OUT_OF_BOUNDARY) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(),
                    detail.placeId(),
                    verifiedStreet,
                    detail.formattedAddress(),
                    AddressFailureReason.OUT_OF_WARD,
                    "Coordinates lie outside authoritative polygon boundary of " + ward.name()
            );
        }

        if (properties.isRequirePolygonBoundary() && spatialState != SpatialVerificationState.VERIFIED_POLYGON) {
            return unverified(
                    catalogVersion,
                    province.code(),
                    province.name(),
                    ward.code(),
                    ward.name(),
                    province.ghnProvinceId(),
                    ward.ghnWardId(),
                    combinedGhnStatus,
                    precision,
                    spatialState,
                    detail.provider(),
                    detail.placeId(),
                    verifiedStreet,
                    detail.formattedAddress(),
                    AddressFailureReason.SPATIAL_BOUNDARY_NOT_AVAILABLE,
                    "Authoritative ward boundary dataset is required but not available"
            );
        }

        // 11. Cryptographic evidence token verification & transaction-safe replay protection.
        // Run AFTER precision, street, province/ward, and spatial rules so an invalid place can never become VERIFIED.
        String submittedToken = trimOrNull(command.verificationToken());
        boolean requireToken = !allowSystemAdminReverify
                && properties.isRequireVerificationToken()
                && currentMode() == AddressVerificationMode.ENFORCE;

        if (submittedToken != null) {
            String expectedFingerprint = CanonicalAddressFingerprint.compute(
                    command.country() != null ? command.country() : detail.country(),
                    province.code(),
                    ward.code(),
                    verifiedStreet,
                    command.addressDetail(),
                    detail.latitude(),
                    detail.longitude(),
                    detail.provider(),
                    detail.placeId()
            );
            String expectedPurpose = mapTargetTypeToPurpose(command.targetType());
            try {
                AddressVerificationTokenService.VerifiedTokenClaims claims = tokenService.verifyToken(
                        submittedToken,
                        command.userId(),
                        expectedPurpose,
                        detail.provider(),
                        detail.placeId(),
                        expectedFingerprint,
                        catalogVersion
                );
                replayGuard.consumeToken(claims.jti(), command.userId(), expectedPurpose, claims.expiresAt());
            } catch (AddressVerificationTokenService.ExpiredTokenException expiredEx) {
                if (currentMode() == AddressVerificationMode.ENFORCE) {
                    throw expiredEx;
                }
                return unverified(
                        catalogVersion,
                        province.code(),
                        province.name(),
                        ward.code(),
                        ward.name(),
                        province.ghnProvinceId(),
                        ward.ghnWardId(),
                        combinedGhnStatus,
                        precision,
                        spatialState,
                        detail.provider(),
                        detail.placeId(),
                        verifiedStreet,
                        detail.formattedAddress(),
                        AddressFailureReason.SUGGESTION_REQUIRED,
                        "Verification token expired during SHADOW mode"
                );
            }
        } else if (requireToken) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Signed address verification token is required"
            );
        }

        // All verification rules satisfied
        return new VerificationResult(
                AddressVerificationStatus.VERIFIED,
                catalogVersion,
                province.code(),
                province.name(),
                ward.code(),
                ward.name(),
                province.ghnProvinceId(),
                ward.ghnWardId(),
                combinedGhnStatus,
                precision,
                spatialState,
                detail.provider(),
                detail.placeId(),
                detail.providerReference(),
                verifiedStreet != null ? verifiedStreet : submittedStreet,
                detail.formattedAddress(),
                detail.latitude().setScale(7, RoundingMode.HALF_UP),
                detail.longitude().setScale(7, RoundingMode.HALF_UP),
                Instant.now(),
                null,
                null
        );
    }

    @Override
    public VerificationResult enforceOrAudit(AddressVerificationCommand command) {
        return executeEnforceOrAudit(command, false);
    }

    @Override
    public VerificationResult enforceOrAuditAdminReverification(AddressVerificationCommand command) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !hasAdminAuthority(auth)) {
            throw new BusinessException(
                    UserErrorCode.USR_PERMISSION_FORBIDDEN,
                    "Administrator role is required for administrative address re-verification"
            );
        }
        AddressVerificationCommand auditTagged = new AddressVerificationCommand(
                command.targetType(),
                command.targetId(),
                command.userId(),
                "ADMIN_REVERIFY",
                command.provinceCode(),
                command.provinceName(),
                command.wardCode(),
                command.wardName(),
                command.streetAddress(),
                command.addressDetail(),
                command.providerPlaceId(),
                command.clientLatitude(),
                command.clientLongitude(),
                command.clientVerificationStatus(),
                command.clientVerifiedFlag(),
                command.verificationToken(),
                command.country()
        );
        return executeEnforceOrAudit(auditTagged, true);
    }

    private VerificationResult executeEnforceOrAudit(AddressVerificationCommand command, boolean allowSystemAdminReverify) {
        AddressVerificationMode mode = currentMode();
        VerificationResult result = verifyInternal(command, allowSystemAdminReverify);

        boolean blocked = (mode == AddressVerificationMode.ENFORCE && !result.isVerified());
        writeAuditLog(command, mode, result, blocked);

        if (blocked) {
            throw new BusinessException(
                    mapFailureToErrorCode(result.failureReason()),
                    result.failureMessage() != null ? result.failureMessage() : "Address verification failed"
            );
        }

        if (!result.isVerified()) {
            log.warn("SHADOW address verification recorded unverified write targetType={} userId={} reason={} province={} ward={}",
                    command.targetType(), command.userId(), result.failureReason(),
                    result.provinceCode(), result.wardCode());
        }
        return result;
    }

    private static boolean hasAdminAuthority(Authentication auth) {
        if (auth.getAuthorities() == null) {
            return false;
        }
        for (GrantedAuthority authority : auth.getAuthorities()) {
            if ("ROLE_ADMIN".equalsIgnoreCase(authority.getAuthority())
                    || "ADMIN".equalsIgnoreCase(authority.getAuthority())) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void recordProfileAddressAttempt(UUID userId, String attemptedAddress, String existingAddress) {
        recordFreeTextAddressAttempt(
                "USER_PROFILE",
                "PROFILE_UPDATE",
                userId,
                userId,
                attemptedAddress,
                existingAddress
        );
    }

    @Override
    public void recordAdminUserAddressAttempt(
            UUID adminId,
            UUID targetUserId,
            String actionType,
            String attemptedAddress,
            String existingAddress
    ) {
        recordFreeTextAddressAttempt(
                "ADMIN_USER",
                actionType != null && !actionType.isBlank() ? actionType.trim() : "ADMIN_USER_WRITE",
                targetUserId,
                targetUserId != null ? targetUserId : adminId,
                attemptedAddress,
                existingAddress
        );
    }

    private void recordFreeTextAddressAttempt(
            String targetType,
            String actionType,
            UUID targetId,
            UUID userId,
            String attemptedAddress,
            String existingAddress
    ) {
        if (attemptedAddress == null || attemptedAddress.isBlank()) {
            return;
        }
        String cleanAttempt = attemptedAddress.trim();
        String cleanExisting = existingAddress != null ? existingAddress.trim() : "";
        if (cleanAttempt.equals(cleanExisting)) {
            return;
        }

        AddressVerificationMode mode = currentMode();
        boolean blocked = mode == AddressVerificationMode.ENFORCE;

        writeAuditLogRaw(
                targetType,
                targetId,
                userId,
                mode,
                actionType,
                AddressVerificationStatus.UNVERIFIED,
                AddressFailureReason.SUGGESTION_REQUIRED,
                null,
                AddressPrecision.UNKNOWN,
                SpatialVerificationState.NOT_AVAILABLE,
                null,
                null,
                blocked
        );

        if (blocked) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED,
                    "Direct free-text user address writes are disabled in ENFORCE mode; select a verified address via autocomplete"
            );
        }
    }

    private void writeAuditLog(
            AddressVerificationCommand cmd,
            AddressVerificationMode mode,
            VerificationResult result,
            boolean blocked
    ) {
        writeAuditLogRaw(
                cmd.targetType(),
                cmd.targetId(),
                cmd.userId(),
                mode,
                cmd.actionType(),
                result.status(),
                result.failureReason(),
                result.provider(),
                result.precision(),
                result.spatialVerification(),
                result.provinceCode(),
                result.wardCode(),
                blocked
        );
    }

    private void writeAuditLogRaw(
            String targetType,
            UUID targetId,
            UUID userId,
            AddressVerificationMode mode,
            String actionType,
            AddressVerificationStatus status,
            AddressFailureReason failureReason,
            String provider,
            AddressPrecision precision,
            SpatialVerificationState spatialState,
            String provinceCode,
            String wardCode,
            boolean blocked
    ) {
        if (auditLogRepository == null) {
            return;
        }
        try {
            auditLogRepository.save(AddressVerificationAuditLogJpaEntity.builder()
                    .targetType(targetType != null ? targetType : "UNKNOWN")
                    .targetId(targetId)
                    .userId(userId)
                    .rolloutMode(mode.name())
                    .actionType(actionType != null ? actionType : "WRITE")
                    .verificationStatus(status.name())
                    .failureReason(failureReason != null ? failureReason.name() : null)
                    .provider(provider)
                    .locationPrecision(precision != null ? precision.name() : AddressPrecision.UNKNOWN.name())
                    .spatialVerificationStatus(spatialState != null ? spatialState.name() : SpatialVerificationState.NOT_AVAILABLE.name())
                    .provinceCode(provinceCode)
                    .wardCode(wardCode)
                    .blocked(blocked)
                    .build());
        } catch (Exception ex) {
            log.warn("Could not persist address verification audit log: {}", ex.getMessage());
        }
    }

    private static GhnMappingStatus resolveCombinedGhnStatus(AdminProvince province, AdminWard ward) {
        if (province.ghnMappingStatus() == GhnMappingStatus.MISMATCH
                || ward.ghnMappingStatus() == GhnMappingStatus.MISMATCH) {
            return GhnMappingStatus.MISMATCH;
        }
        if (province.ghnMappingStatus() == GhnMappingStatus.MATCHED
                && ward.ghnMappingStatus() == GhnMappingStatus.MATCHED
                && province.ghnProvinceId() != null
                && ward.ghnWardId() != null) {
            return GhnMappingStatus.MATCHED;
        }
        return GhnMappingStatus.UNMAPPED;
    }

    private static boolean provinceNameAgrees(AdminProvince expected, String candidateName) {
        if (candidateName == null || candidateName.isBlank()) {
            return true;
        }
        return matchesAdminName(expected.name(), expected.aliases(), candidateName);
    }

    private static boolean wardNameAgrees(AdminWard expected, String candidateName) {
        if (candidateName == null || candidateName.isBlank()) {
            return true;
        }
        return matchesAdminName(expected.name(), expected.aliases(), candidateName);
    }

    private static boolean matchesAdminName(String canonicalName, java.util.List<String> aliases, String candidate) {
        String normActual = AddressNormalizationUtils.normalizeAdminName(candidate);
        if (normActual.isEmpty()) {
            return false;
        }
        if (AddressNormalizationUtils.normalizeAdminName(canonicalName).equals(normActual)) {
            return true;
        }
        return aliases != null && aliases.stream()
                .map(AddressNormalizationUtils::normalizeAdminName)
                .anyMatch(normActual::equals);
    }

    private static boolean matchesProvince(AdminProvince expected, PlaceDetailResult actual) {
        if (actual.provinceCode() != null && !actual.provinceCode().isBlank()) {
            return expected.code().equalsIgnoreCase(actual.provinceCode().trim());
        }
        return actual.provinceName() != null && !actual.provinceName().isBlank()
                && matchesAdminName(expected.name(), expected.aliases(), actual.provinceName());
    }

    private static boolean matchesWard(AdminWard expected, PlaceDetailResult actual) {
        if (actual.wardCode() != null && !actual.wardCode().isBlank()) {
            return expected.code().equalsIgnoreCase(actual.wardCode().trim());
        }
        return actual.wardName() != null && !actual.wardName().isBlank()
                && matchesAdminName(expected.name(), expected.aliases(), actual.wardName());
    }

    private static UserErrorCode mapFailureToErrorCode(AddressFailureReason reason) {
        if (reason == null) {
            return UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED;
        }
        return switch (reason) {
            case SUGGESTION_REQUIRED -> UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED;
            case NOT_FOUND -> UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND;
            case LOW_PRECISION -> UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW;
            case OUT_OF_WARD -> UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY;
            case PROVINCE_MISMATCH -> UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH;
            case PROVIDER_UNAVAILABLE, SPATIAL_BOUNDARY_NOT_AVAILABLE -> UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE;
            case ADMINISTRATIVE_MAPPING_MISMATCH -> UserErrorCode.USR_ADDRESS_ADMIN_MAPPING_MISMATCH;
            case TAMPERED_VERIFICATION -> UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED;
            case LEGACY_UNVERIFIED -> UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED;
        };
    }

    private static VerificationResult unverified(
            String catalogVersion,
            String provinceCode,
            String provinceName,
            String wardCode,
            String wardName,
            Long ghnProvinceId,
            Long ghnWardId,
            GhnMappingStatus ghnMappingStatus,
            AddressPrecision precision,
            SpatialVerificationState spatialVerification,
            String provider,
            String providerPlaceId,
            String verifiedStreetAddress,
            String formattedAddress,
            AddressFailureReason failureReason,
            String failureMessage
    ) {
        return new VerificationResult(
                AddressVerificationStatus.UNVERIFIED,
                catalogVersion,
                provinceCode,
                provinceName,
                wardCode,
                wardName,
                ghnProvinceId,
                ghnWardId,
                ghnMappingStatus,
                precision,
                spatialVerification,
                provider,
                providerPlaceId,
                null,
                verifiedStreetAddress,
                formattedAddress,
                null,
                null,
                null,
                failureReason,
                failureMessage
        );
    }

    private static String mapTargetTypeToPurpose(String targetType) {
        if (targetType == null || targetType.isBlank()) {
            return AddressVerificationTokenService.PURPOSE_USER_ADDRESS;
        }
        String norm = targetType.trim().toUpperCase(java.util.Locale.ROOT);
        return switch (norm) {
            case "USER_ADDRESS" -> AddressVerificationTokenService.PURPOSE_USER_ADDRESS;
            case "STORE_REGISTRATION", "STORE" -> AddressVerificationTokenService.PURPOSE_STORE_REGISTRATION;
            case "SELLER_REGISTRATION" -> AddressVerificationTokenService.PURPOSE_SELLER_REGISTRATION;
            default -> throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Unsupported address verification targetType: " + norm
            );
        };
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a.trim();
        if (b != null && !b.isBlank()) return b.trim();
        return null;
    }

    private static String trimOrNull(String v) {
        return (v != null && !v.isBlank()) ? v.trim() : null;
    }
}
