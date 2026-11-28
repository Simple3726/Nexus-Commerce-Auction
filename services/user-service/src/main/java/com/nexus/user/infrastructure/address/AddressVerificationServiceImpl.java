package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.domain.port.address.SpatialBoundaryChecker;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class AddressVerificationServiceImpl implements AddressVerificationService {

    private static final double REVERSE_OUTAGE_SOFT_TOLERANCE_METERS = 300.0;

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
        return verifyInternal(command, false, false);
    }

    @Override
    public VerificationResult evaluateManualOrPlaceChallenge(AddressVerificationCommand command) {
        return verifyInternal(command, false, true);
    }

    private VerificationResult verifyInternal(
            AddressVerificationCommand command,
            boolean allowSystemAdminReverify,
            boolean challengeEvaluationOnly
    ) {
        String catalogVersion = divisionCatalog.metadata().version();
        String clientStatus = trimOrNull(command.clientVerificationStatus());
        String pinToken = trimOrNull(command.pinConfirmationToken());

        // 1. Client can never self-certify VERIFIED (except persisted admin re-verify) or PIN_CONFIRMED without valid server PCT
        boolean spoofedVerified = !allowSystemAdminReverify
                && ("VERIFIED".equalsIgnoreCase(clientStatus) || Boolean.TRUE.equals(command.clientVerifiedFlag()));
        boolean spoofedPinConfirmed = !allowSystemAdminReverify
                && "PIN_CONFIRMED".equalsIgnoreCase(clientStatus)
                && pinToken == null;
        if (spoofedVerified || spoofedPinConfirmed) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Client cannot set verificationStatus directly without valid server verification evidence"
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
                    command.provinceCode(), command.provinceName(),
                    command.wardCode(), command.wardName(),
                    null, null, GhnMappingStatus.UNMAPPED,
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), command.providerPlaceId(),
                    null, null,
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
                    null, command.provinceName(),
                    null, command.wardName(),
                    null, null, GhnMappingStatus.UNMAPPED,
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), null, null, null,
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
                    province.code(), province.name(),
                    null, command.wardName(),
                    province.ghnProvinceId(), null, province.ghnMappingStatus(),
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), null, null, null,
                    AddressFailureReason.OUT_OF_WARD,
                    wardOpt.isEmpty()
                            ? "Ward / Commune does not belong to " + province.name()
                            : "Provided ward name conflicts with selected administrative ward code"
            );
        }
        AdminWard ward = wardOpt.get();
        GhnMappingStatus combinedGhnStatus = resolveCombinedGhnStatus(province, ward);

        // 2b. Admin approval re-verification shortcut for already-stored PIN_CONFIRMED seller registrations
        if (allowSystemAdminReverify
                && "PIN_CONFIRMED".equalsIgnoreCase(clientStatus)
                && trimOrNull(command.providerPlaceId()) == null
                && command.clientLatitude() != null
                && command.clientLongitude() != null) {
            return new VerificationResult(
                    AddressVerificationStatus.PIN_CONFIRMED,
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.STREET, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), null, "pin_confirmed:admin_approved",
                    null, null,
                    command.clientLatitude().setScale(7, RoundingMode.HALF_UP),
                    command.clientLongitude().setScale(7, RoundingMode.HALF_UP),
                    Instant.now(), null, null, null
            );
        }

        // 3. Branch 1: Server-challenged Pin Confirmation Token (PCT) submission
        if (pinToken != null) {
            return handlePinConfirmationSubmission(
                    command, catalogVersion, province, ward, combinedGhnStatus, pinToken
            );
        }

        // 4. Authoritative catalog & provider availability check
        String submittedStreet = trimOrNull(command.streetAddress());
        String placeId = trimOrNull(command.providerPlaceId());

        if (!divisionCatalog.isAuthoritative() || !suggestionProvider.isAvailable() || !suggestionProvider.isAuthoritative()) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), placeId, null, null,
                    AddressFailureReason.PROVIDER_UNAVAILABLE,
                    !divisionCatalog.isAuthoritative()
                            ? "Authoritative administrative division catalog is unavailable"
                            : "Authoritative address verification provider is unavailable"
            );
        }

        // 5. Lookup place details (Branch 2) or geocode manual address (Branch 3)
        boolean isManual = (placeId == null);
        if (isManual && !AddressNormalizationUtils.hasMeaningfulStreetTokens(submittedStreet)) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), null, null, null,
                    AddressFailureReason.SUGGESTION_REQUIRED,
                    "Please enter a valid street address or select a verified suggestion"
            );
        }

        Optional<PlaceDetailResult> detailOpt;
        try {
            detailOpt = isManual
                    ? suggestionProvider.geocodeManualAddress(submittedStreet, ward.name(), province.name(), province.code(), ward.code())
                    : suggestionProvider.getPlaceDetail(placeId, province.code(), ward.code());
        } catch (BusinessException ex) {
            if (ex.getErrorCode() == UserErrorCode.USR_ADDRESS_RATE_LIMITED) {
                if (challengeEvaluationOnly || currentMode() == AddressVerificationMode.ENFORCE) {
                    throw ex;
                }
                return unverified(
                        catalogVersion,
                        province.code(), province.name(),
                        ward.code(), ward.name(),
                        province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                        AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                        suggestionProvider.providerName(), placeId, null, null,
                        AddressFailureReason.PROVIDER_UNAVAILABLE, ex.getMessage()
                );
            }
            if (ex.getErrorCode() == UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE) {
                if (challengeEvaluationOnly) {
                    throw ex;
                }
                return unverified(
                        catalogVersion,
                        province.code(), province.name(),
                        ward.code(), ward.name(),
                        province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                        AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                        suggestionProvider.providerName(), placeId, null, null,
                        AddressFailureReason.PROVIDER_UNAVAILABLE, ex.getMessage()
                );
            }
            throw ex;
        }

        if (detailOpt.isEmpty()) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.UNKNOWN, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), placeId, null, null,
                    AddressFailureReason.NOT_FOUND,
                    "Không tìm thấy hoặc chưa thể xác minh địa chỉ này"
            );
        }

        PlaceDetailResult detail = detailOpt.get();
        AddressPrecision precision = detail.precision() != null ? detail.precision() : AddressPrecision.UNKNOWN;
        String verifiedStreet = trimOrNull(detail.streetAddress());

        if (!detail.authoritative() || detail.latitude() == null || detail.longitude() == null) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.NOT_AVAILABLE,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.LOW_PRECISION,
                    "Address precision (" + precision + ") or provider authority is insufficient"
            );
        }

        if (!"vietnam".equals(AddressNormalizationUtils.normalizeCountry(detail.country()))) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.PROVINCE_MISMATCH,
                    "Resolved location is outside Vietnam"
            );
        }

        // 6. Anti-tampering on client coordinates when provided alongside placeId
        if (!isManual && (command.clientLatitude() != null || command.clientLongitude() != null)) {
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

        // 7. Province match check
        if (!matchesProvince(province, detail)) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(), detail.placeId(), detail.streetAddress(), detail.formattedAddress(),
                    AddressFailureReason.PROVINCE_MISMATCH,
                    "Resolved location belongs to '" + detail.provinceName() + "', outside '" + province.name() + "'"
            );
        }

        // 8. Admin/centroid guard (never treat bare province or non-road centroids as deliverable)
        boolean roadAgrees = AddressNormalizationUtils.streetRoadAgrees(
                submittedStreet, detail.streetAddress(), detail.formattedAddress()
        );
        if (precision == AddressPrecision.PROVINCE_CENTROID
                || precision == AddressPrecision.APPROXIMATE
                || precision == AddressPrecision.UNKNOWN
                || (precision == AddressPrecision.WARD_CENTROID && !roadAgrees)) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.NOT_AVAILABLE,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.LOW_PRECISION,
                    "Address precision (" + precision + ") resolves only to administrative centroid"
            );
        }

        // 9. Explicit ward contradiction vs missing Google ward evaluation
        boolean googleWardPresent = hasWardEvidence(detail);
        boolean wardMatched = googleWardPresent && matchesWard(ward, detail);
        if (googleWardPresent && !wardMatched) {
            boolean hardContradiction = isHardWardContradiction(province.code(), detail);
            if (hardContradiction && !detail.partialMatch()) {
                return unverified(
                        catalogVersion,
                        province.code(), province.name(),
                        ward.code(), ward.name(),
                        province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                        precision, SpatialVerificationState.OUT_OF_BOUNDARY,
                        detail.provider(), detail.placeId(), detail.streetAddress(), detail.formattedAddress(),
                        AddressFailureReason.OUT_OF_WARD,
                        "Resolved location belongs to '" + detail.wardName() + "', outside '" + ward.name() + "'"
                );
            }
            if (!isManual) {
                return unverified(
                        catalogVersion,
                        province.code(), province.name(),
                        ward.code(), ward.name(),
                        province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                        precision, SpatialVerificationState.OUT_OF_BOUNDARY,
                        detail.provider(), detail.placeId(), detail.streetAddress(), detail.formattedAddress(),
                        AddressFailureReason.OUT_OF_WARD,
                        "Resolved location belongs to '" + detail.wardName() + "', outside '" + ward.name() + "'"
                );
            }
        }

        // 10. Street edit check for selected suggestions (Flow A)
        if (!isManual) {
            if (submittedStreet == null || verifiedStreet == null
                    || !AddressNormalizationUtils.normalizeStreetText(submittedStreet)
                            .equals(AddressNormalizationUtils.normalizeStreetText(verifiedStreet))) {
                if (verifiedStreet != null && !verifiedStreet.isBlank()
                        && precision == AddressPrecision.ROOFTOP && detail.hasStreetNumber()) {
                    return unverified(
                            catalogVersion,
                            province.code(), province.name(),
                            ward.code(), ward.name(),
                            province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                            precision, SpatialVerificationState.NOT_AVAILABLE,
                            detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                            AddressFailureReason.SUGGESTION_REQUIRED,
                            "Street address must match the selected verified place suggestion; use addressDetail for unit/floor info"
                    );
                }
            }
        }

        // 11. Determine strict VERIFIED vs Shopee-style NEEDS_PIN_CONFIRMATION
        boolean strictVerifiedEligible = !detail.ambiguousProvinceWide()
                && detail.candidateCount() == 1
                && !detail.partialMatch()
                && precision == AddressPrecision.ROOFTOP
                && detail.hasStreetNumber()
                && verifiedStreet != null
                && wardMatched
                && (!isManual || roadAgrees);

        if (!strictVerifiedEligible) {
            boolean canTriggerPinChallenge = tokenService.isSigningConfigured()
                    && command.userId() != null
                    && submittedStreet != null
                    && trimOrNull(command.verificationToken()) == null
                    && (isManual
                        ? (verifiedStreet != null || roadAgrees)
                        : (challengeEvaluationOnly && verifiedStreet != null));
            if (canTriggerPinChallenge) {
                return buildPinConfirmationChallengeResult(
                        command, catalogVersion, province, ward, combinedGhnStatus, detail, precision, roadAgrees
                );
            }
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.NOT_AVAILABLE,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.LOW_PRECISION,
                    "Address precision (" + precision + ") or premise street/number evidence is insufficient; exact house/building location required"
            );
        }

        // 12. Optional legacy PostGIS spatial boundary gate (disabled in Google Hybrid G1/G2)
        SpatialVerificationState spatialState = spatialBoundaryChecker.isAvailable()
                ? spatialBoundaryChecker.verifyContainment(province.code(), ward.code(), detail.latitude(), detail.longitude())
                : SpatialVerificationState.NOT_AVAILABLE;

        if (spatialState == SpatialVerificationState.OUT_OF_BOUNDARY) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, SpatialVerificationState.OUT_OF_BOUNDARY,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.OUT_OF_WARD,
                    "Coordinates lie outside authoritative boundary of " + ward.name()
            );
        }

        if (properties.isRequirePolygonBoundary() && spatialState != SpatialVerificationState.VERIFIED_POLYGON) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    precision, spatialState,
                    detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
                    AddressFailureReason.SPATIAL_BOUNDARY_NOT_AVAILABLE,
                    "Authoritative ward boundary dataset is required but not available"
            );
        }

        // 13. Strict AVT verification & transactional replay protection
        if (!challengeEvaluationOnly) {
            String submittedToken = trimOrNull(command.verificationToken());
            boolean requireToken = !allowSystemAdminReverify
                    && properties.isRequireVerificationToken()
                    && currentMode() == AddressVerificationMode.ENFORCE;

            if (submittedToken != null) {
                String tokenStreet = isManual && submittedStreet != null ? submittedStreet : verifiedStreet;
                String expectedFingerprint = CanonicalAddressFingerprint.compute(
                        command.country() != null ? command.country() : detail.country(),
                        province.code(),
                        ward.code(),
                        tokenStreet,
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
                            province.code(), province.name(),
                            ward.code(), ward.name(),
                            province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                            precision, spatialState,
                            detail.provider(), detail.placeId(), verifiedStreet, detail.formattedAddress(),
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
        }

        return new VerificationResult(
                AddressVerificationStatus.VERIFIED,
                catalogVersion,
                province.code(), province.name(),
                ward.code(), ward.name(),
                province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                precision, spatialState,
                detail.provider(), detail.placeId(), detail.providerReference(),
                verifiedStreet != null ? verifiedStreet : submittedStreet,
                detail.formattedAddress(),
                detail.latitude().setScale(7, RoundingMode.HALF_UP),
                detail.longitude().setScale(7, RoundingMode.HALF_UP),
                Instant.now(),
                null, null, null
        );
    }

    private VerificationResult handlePinConfirmationSubmission(
            AddressVerificationCommand command,
            String catalogVersion,
            AdminProvince province,
            AdminWard ward,
            GhnMappingStatus combinedGhnStatus,
            String pinToken
    ) {
        if (command.clientLatitude() == null || command.clientLongitude() == null) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Pin coordinates are required alongside pin confirmation token"
            );
        }
        String submittedStreet = trimOrNull(command.streetAddress());
        if (submittedStreet == null) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Street address is required for pin confirmation"
            );
        }

        BigDecimal clientLat = command.clientLatitude().setScale(7, RoundingMode.HALF_UP);
        BigDecimal clientLng = command.clientLongitude().setScale(7, RoundingMode.HALF_UP);
        String expectedPurpose = mapTargetTypeToPurpose(command.targetType());
        String textFingerprint = CanonicalAddressFingerprint.computeTextOnly(
                command.country(), province.code(), ward.code(), submittedStreet, command.addressDetail()
        );

        AddressVerificationTokenService.VerifiedPinChallengeClaims claims;
        try {
            claims = tokenService.verifyPinChallengeToken(
                    pinToken,
                    command.userId(),
                    expectedPurpose,
                    province.code(),
                    ward.code(),
                    textFingerprint,
                    catalogVersion
            );
        } catch (AddressVerificationTokenService.ExpiredTokenException expiredEx) {
            if (currentMode() == AddressVerificationMode.ENFORCE) {
                throw expiredEx;
            }
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.STREET, SpatialVerificationState.NOT_AVAILABLE,
                    suggestionProvider.providerName(), null, null, null,
                    AddressFailureReason.PIN_CONFIRMATION_REQUIRED,
                    "Pin confirmation challenge expired during SHADOW mode"
            );
        }

        double anchorDist = AddressNormalizationUtils.haversineMeters(
                claims.anchorLat(), claims.anchorLng(), clientLat, clientLng
        );
        if (anchorDist > claims.maxRadiusMeters()
                || (claims.viewport() != null
                        && !claims.viewport().containsBuffered(clientLat, clientLng, properties.getPinViewportBufferMeters()))) {
            return unverified(
                    catalogVersion,
                    province.code(), province.name(),
                    ward.code(), ward.name(),
                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                    AddressPrecision.APPROXIMATE, SpatialVerificationState.OUT_OF_BOUNDARY,
                    claims.provider(), null, null, null,
                    AddressFailureReason.OUT_OF_WARD,
                    "Pinned location is outside the allowed area for the resolved address"
            );
        }

        if (anchorDist > properties.getPinReverseGeocodeTriggerMeters() && suggestionProvider.isAvailable()) {
            try {
                Optional<PlaceDetailResult> revOpt = suggestionProvider.reverseGeocodeCoordinates(clientLat, clientLng);
                if (revOpt.isPresent()) {
                    PlaceDetailResult rev = revOpt.get();
                    if ((rev.provinceCode() != null && !rev.provinceCode().isBlank())
                            || (rev.provinceName() != null && !rev.provinceName().isBlank())) {
                        if (!matchesProvince(province, rev)) {
                            return unverified(
                                    catalogVersion,
                                    province.code(), province.name(),
                                    ward.code(), ward.name(),
                                    province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                                    AddressPrecision.APPROXIMATE, SpatialVerificationState.OUT_OF_BOUNDARY,
                                    claims.provider(), rev.placeId(), null, rev.formattedAddress(),
                                    AddressFailureReason.PROVINCE_MISMATCH,
                                    "Pinned coordinates fall in a different province than selected"
                            );
                        }
                    }
                    if (isHardWardContradiction(province.code(), rev) && !matchesWard(ward, rev)) {
                        return unverified(
                                catalogVersion,
                                province.code(), province.name(),
                                ward.code(), ward.name(),
                                province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                                AddressPrecision.APPROXIMATE, SpatialVerificationState.OUT_OF_BOUNDARY,
                                claims.provider(), rev.placeId(), null, rev.formattedAddress(),
                                AddressFailureReason.OUT_OF_WARD,
                                "Pinned coordinates fall in '" + rev.wardName() + "', outside '" + ward.name() + "'"
                        );
                    }
                }
            } catch (BusinessException ex) {
                if (ex.getErrorCode() == UserErrorCode.USR_ADDRESS_RATE_LIMITED && currentMode() == AddressVerificationMode.ENFORCE) {
                    throw ex;
                }
                if (anchorDist > REVERSE_OUTAGE_SOFT_TOLERANCE_METERS && currentMode() == AddressVerificationMode.ENFORCE) {
                    return unverified(
                            catalogVersion,
                            province.code(), province.name(),
                            ward.code(), ward.name(),
                            province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                            AddressPrecision.APPROXIMATE, SpatialVerificationState.NOT_AVAILABLE,
                            claims.provider(), null, null, null,
                            AddressFailureReason.PROVIDER_UNAVAILABLE,
                            "Unable to validate distant pin coordinates while provider is unavailable"
                    );
                }
                log.warn("Reverse geocode check skipped on bounded pin drift ({}m): {}", Math.round(anchorDist), ex.getMessage());
            }
        }

        replayGuard.consumeToken(claims.jti(), command.userId(), expectedPurpose, claims.expiresAt());

        String effectivePlaceId = (claims.referenceId() != null && !claims.referenceId().startsWith("geocode:"))
                ? claims.referenceId()
                : null;
        return new VerificationResult(
                AddressVerificationStatus.PIN_CONFIRMED,
                catalogVersion,
                province.code(), province.name(),
                ward.code(), ward.name(),
                province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                AddressPrecision.STREET,
                SpatialVerificationState.NOT_AVAILABLE,
                claims.provider(),
                effectivePlaceId,
                "pin_confirmed:anchor_dist=" + Math.round(anchorDist) + "m",
                null,
                null,
                clientLat,
                clientLng,
                Instant.now(),
                null, null, null
        );
    }

    private VerificationResult buildPinConfirmationChallengeResult(
            AddressVerificationCommand command,
            String catalogVersion,
            AdminProvince province,
            AdminWard ward,
            GhnMappingStatus combinedGhnStatus,
            PlaceDetailResult detail,
            AddressPrecision precision,
            boolean roadAgrees
    ) {
        int maxDrift = resolveMaxDriftMeters(precision, detail);
        String reasonCode = resolveChallengeReasonCode(precision, detail, ward, roadAgrees);
        String purpose = mapTargetTypeToPurpose(command.targetType());
        String referenceId = detail.placeId() != null && !detail.placeId().isBlank()
                ? detail.placeId().trim()
                : ("geocode:" + detail.latitude().toPlainString() + "," + detail.longitude().toPlainString());
        String textFingerprint = CanonicalAddressFingerprint.computeTextOnly(
                command.country(), province.code(), ward.code(),
                command.streetAddress().trim(), command.addressDetail()
        );

        AddressVerificationTokenService.IssuedVerificationToken issuedPct = tokenService.mintPinChallengeToken(
                command.userId(),
                purpose,
                detail.provider() != null ? detail.provider() : suggestionProvider.providerName(),
                referenceId,
                textFingerprint,
                province.code(),
                ward.code(),
                detail.latitude(),
                detail.longitude(),
                maxDrift,
                detail.viewport(),
                catalogVersion
        );

        PinConfirmationChallengeData challenge = new PinConfirmationChallengeData(
                detail.latitude().setScale(7, RoundingMode.HALF_UP),
                detail.longitude().setScale(7, RoundingMode.HALF_UP),
                detail.viewport(),
                maxDrift,
                reasonCode,
                issuedPct.token(),
                issuedPct.expiresAt()
        );

        return new VerificationResult(
                AddressVerificationStatus.UNVERIFIED,
                catalogVersion,
                province.code(), province.name(),
                ward.code(), ward.name(),
                province.ghnProvinceId(), ward.ghnWardId(), combinedGhnStatus,
                precision,
                SpatialVerificationState.NOT_AVAILABLE,
                detail.provider(),
                detail.placeId(),
                detail.providerReference(),
                trimOrNull(detail.streetAddress()),
                detail.formattedAddress(),
                detail.latitude().setScale(7, RoundingMode.HALF_UP),
                detail.longitude().setScale(7, RoundingMode.HALF_UP),
                null,
                AddressFailureReason.PIN_CONFIRMATION_REQUIRED,
                "Vui lòng xác nhận vị trí ghim trên bản đồ cho địa chỉ này",
                challenge
        );
    }

    private int resolveMaxDriftMeters(AddressPrecision precision, PlaceDetailResult detail) {
        if (detail.ambiguousProvinceWide() || detail.candidateCount() > 1 || precision == AddressPrecision.WARD_CENTROID) {
            return Math.max(500, properties.getPinMaxDriftAreaMeters());
        }
        if (precision == AddressPrecision.STREET || "POI_NO_NUMBER".equals(detail.premiseType()) || detail.partialMatch()) {
            return Math.max(300, properties.getPinMaxDriftStreetMeters());
        }
        return Math.max(200, properties.getPinMaxDriftPremiseMeters());
    }

    private static String resolveChallengeReasonCode(
            AddressPrecision precision,
            PlaceDetailResult detail,
            AdminWard expectedWard,
            boolean roadAgrees
    ) {
        if (detail.ambiguousProvinceWide() || detail.candidateCount() > 1) {
            return "AMBIGUOUS_CANDIDATES";
        }
        if (detail.partialMatch()) {
            return "PARTIAL_MATCH";
        }
        if (!hasWardEvidence(detail) || !matchesWard(expectedWard, detail)) {
            return "UNMAPPED_OR_MISSING_WARD";
        }
        if (precision == AddressPrecision.RANGE_INTERPOLATED) {
            return "RANGE_INTERPOLATED";
        }
        if (!detail.hasStreetNumber() || !roadAgrees) {
            return "PIN_CONFIRMATION_REQUIRED";
        }
        return "STREET_LEVEL_MATCH";
    }

    private boolean isHardWardContradiction(String expectedProvinceCode, PlaceDetailResult detail) {
        if (detail.wardCode() != null && !detail.wardCode().isBlank()) {
            return true;
        }
        if (detail.wardName() == null || detail.wardName().isBlank()) {
            return false;
        }
        return divisionCatalog.findWard(expectedProvinceCode, detail.wardName()).isPresent();
    }

    private static boolean hasWardEvidence(PlaceDetailResult detail) {
        return (detail.wardCode() != null && !detail.wardCode().isBlank())
                || (detail.wardName() != null && !detail.wardName().isBlank());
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
                command.country(),
                command.pinConfirmationToken()
        );
        return executeEnforceOrAudit(auditTagged, true);
    }

    private VerificationResult executeEnforceOrAudit(AddressVerificationCommand command, boolean allowSystemAdminReverify) {
        AddressVerificationMode mode = currentMode();
        VerificationResult result = verifyInternal(command, allowSystemAdminReverify, false);

        boolean blocked = (mode == AddressVerificationMode.ENFORCE && !result.isAcceptedForWrite());
        writeAuditLog(command, mode, result, blocked);

        if (blocked) {
            if (result.failureReason() == AddressFailureReason.PIN_CONFIRMATION_REQUIRED && result.pinChallenge() != null) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PIN_CONFIRMATION_REQUIRED,
                        result.failureMessage() != null ? result.failureMessage() : "Pin confirmation required",
                        result.pinChallenge()
                );
            }
            throw new BusinessException(
                    mapFailureToErrorCode(result.failureReason()),
                    result.failureMessage() != null ? result.failureMessage() : "Address verification failed"
            );
        }

        if (!result.isAcceptedForWrite()) {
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
        recordFreeTextAddressAttempt("USER_PROFILE", "PROFILE_UPDATE", userId, userId, attemptedAddress, existingAddress);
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
            case PIN_CONFIRMATION_REQUIRED -> UserErrorCode.USR_ADDRESS_PIN_CONFIRMATION_REQUIRED;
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
                provinceCode, provinceName,
                wardCode, wardName,
                ghnProvinceId, ghnWardId, ghnMappingStatus,
                precision, spatialVerification,
                provider, providerPlaceId, null,
                verifiedStreetAddress, formattedAddress,
                null, null, null,
                failureReason, failureMessage, null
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
