package com.nexus.user.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.application.dto.ManualAddressVerifyRequest;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationServiceImpl;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
import com.nexus.user.infrastructure.address.UnavailableSpatialBoundaryChecker;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Backend suggestion, manual geocoding, and place-detail service backed by pluggable AddressSuggestionProvider.
 * Never caches user-bound AVT or PCT tokens in shared Redis entries, and handles Redis outages gracefully.
 */
@Slf4j
@Service
public class GeocodingServiceImpl implements GeocodingService {

    private static final long SESSION_MARKER_TTL_SECONDS = 180L;
    private static final long MAX_SUGGESTION_CACHE_TTL_SECONDS = 3600L;
    private static final long MAX_PLACE_DETAIL_CACHE_TTL_SECONDS = 86400L;
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final AddressSuggestionProvider suggestionProvider;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final AddressVerificationProperties properties;
    private final StringRedisTemplate redisTemplate;
    private final AddressVerificationTokenService tokenService;
    private final AddressVerificationService addressVerificationService;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public GeocodingServiceImpl(
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            AddressVerificationProperties properties,
            StringRedisTemplate redisTemplate
    ) {
        this(
                suggestionProvider,
                divisionCatalog,
                properties,
                redisTemplate,
                new AddressVerificationTokenService(properties),
                null
        );
    }

    public GeocodingServiceImpl(
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            AddressVerificationProperties properties,
            StringRedisTemplate redisTemplate,
            AddressVerificationTokenService tokenService
    ) {
        this(suggestionProvider, divisionCatalog, properties, redisTemplate, tokenService, null);
    }

    @Autowired
    public GeocodingServiceImpl(
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            AddressVerificationProperties properties,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) AddressVerificationTokenService tokenService,
            @Autowired(required = false) AddressVerificationService addressVerificationService
    ) {
        this.suggestionProvider = suggestionProvider;
        this.divisionCatalog = divisionCatalog;
        this.properties = properties;
        this.redisTemplate = redisTemplate;
        this.tokenService = tokenService != null ? tokenService : new AddressVerificationTokenService(properties);
        this.addressVerificationService = addressVerificationService != null
                ? addressVerificationService
                : new AddressVerificationServiceImpl(
                        properties,
                        suggestionProvider,
                        divisionCatalog,
                        new UnavailableSpatialBoundaryChecker(),
                        null,
                        this.tokenService,
                        null
                );
    }

    @Override
    public List<GeocodeSuggestionResponse> autocomplete(String query, Double lat, Double lng, int limit) {
        return autocomplete(query, null, null, null, null, null, lat, lng, limit);
    }

    @Override
    public List<GeocodeSuggestionResponse> autocomplete(
            String query,
            String province,
            String ward,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng,
            int limit
    ) {
        return autocomplete(query, province, ward, provinceCode, wardCode, null, lat, lng, limit);
    }

    @Override
    public List<GeocodeSuggestionResponse> autocomplete(
            String query,
            String province,
            String ward,
            String provinceCode,
            String wardCode,
            String sessionToken,
            Double lat,
            Double lng,
            int limit
    ) {
        if (query == null || query.trim().length() < 2) {
            return Collections.emptyList();
        }
        String cleanQuery = query.trim();
        if (cleanQuery.length() > 200) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Query must not exceed 200 characters");
        }
        int safeLimit = Math.min(Math.max(limit, 1), 10);

        String resolvedProvCode = null;
        String resolvedProvName = province;
        if ((provinceCode != null && !provinceCode.isBlank()) || (province != null && !province.isBlank())) {
            AdminProvince matchedProv = divisionCatalog.findProvince(
                    provinceCode != null && !provinceCode.isBlank() ? provinceCode : province
            ).orElse(null);
            if (matchedProv != null) {
                resolvedProvCode = matchedProv.code();
                resolvedProvName = matchedProv.name();
            }
        }

        String resolvedWardCode = null;
        String resolvedWardName = ward;
        if (resolvedProvCode != null && ((wardCode != null && !wardCode.isBlank()) || (ward != null && !ward.isBlank()))) {
            AdminWard matchedWard = divisionCatalog.findWard(
                    resolvedProvCode,
                    wardCode != null && !wardCode.isBlank() ? wardCode : ward
            ).orElse(null);
            if (matchedWard != null) {
                resolvedWardCode = matchedWard.code();
                resolvedWardName = matchedWard.name();
            }
        }

        if (!suggestionProvider.isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address suggestion provider is not configured or unavailable"
            );
        }

        String cleanSession = normalizeValidatedSessionToken(sessionToken);
        if (cleanSession != null) {
            enforceSessionCallCap(cleanSession);
        }

        String providerKey = normalizeCacheSegment(suggestionProvider.providerName());
        String catalogVersion = normalizeCacheSegment(
                divisionCatalog != null && divisionCatalog.metadata() != null
                        ? divisionCatalog.metadata().version()
                        : null
        );
        String cacheKey = String.format("addr:suggest:v2:%s:%s:%s:%s:%s:%d",
                providerKey,
                catalogVersion,
                sha256Hex(cleanQuery.toLowerCase(Locale.ROOT)),
                resolvedProvCode != null ? resolvedProvCode : "",
                resolvedWardCode != null ? resolvedWardCode : "",
                safeLimit);

        List<GeocodeSuggestionResponse> cached = readFromCache(cacheKey, new TypeReference<>() {});
        if (cached != null && !cached.isEmpty()) {
            return cached;
        }

        List<AddressSuggestion> providerResults = suggestionProvider.suggest(new AddressSuggestionQuery(
                cleanQuery,
                resolvedProvCode,
                resolvedProvName,
                resolvedWardCode,
                resolvedWardName,
                lat,
                lng,
                safeLimit,
                cleanSession
        ));

        if (cleanSession != null && !providerResults.isEmpty()) {
            incrementSessionMarker(cleanSession);
        }

        List<GeocodeSuggestionResponse> mapped = providerResults.stream()
                .map(s -> GeocodeSuggestionResponse.builder()
                        .placeId(s.placeId())
                        .description(s.description())
                        .mainText(s.mainText())
                        .secondaryText(s.secondaryText())
                        .streetAddress(s.streetAddress())
                        .ward(s.wardName())
                        .province(s.provinceName())
                        .provinceCode(s.provinceCode())
                        .wardCode(s.wardCode())
                        .latitude(s.latitude())
                        .longitude(s.longitude())
                        .precision(s.precision() != null ? s.precision().name() : AddressPrecision.UNKNOWN.name())
                        .authoritative(s.authoritative())
                        .provider(s.provider())
                        .build())
                .toList();

        if (!mapped.isEmpty()) {
            long boundedSuggestTtl = Math.min(Math.max(properties.getSuggestionCacheTtlSeconds(), 1L), MAX_SUGGESTION_CACHE_TTL_SECONDS);
            writeToCache(cacheKey, mapped, boundedSuggestTtl);
        }
        return mapped;
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(String placeId, Double lat, Double lng) {
        return getPlaceDetail(placeId, null, null, lat, lng);
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(
            String placeId,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(null, AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                placeId, provinceCode, wardCode, lat, lng);
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(
            UUID actorId,
            String purpose,
            String placeId,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(actorId, purpose, placeId, provinceCode, wardCode, null, null, lat, lng);
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(
            UUID actorId,
            String purpose,
            String placeId,
            String provinceCode,
            String wardCode,
            String addressDetail,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(actorId, purpose, placeId, provinceCode, wardCode, addressDetail, null, lat, lng);
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(
            UUID actorId,
            String purpose,
            String placeId,
            String provinceCode,
            String wardCode,
            String addressDetail,
            String sessionToken,
            Double lat,
            Double lng
    ) {
        String normalizedPurpose = AddressVerificationTokenService.normalizePurposeOrDefault(purpose);
        if (placeId == null || placeId.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, "Place ID is required");
        }
        AddressDetailPolicy.Assessment detailAssessment = AddressDetailPolicy.assess(addressDetail);
        if (!detailAssessment.isSafeOrEmpty()) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, detailAssessment.rejectionReason());
        }
        if (!suggestionProvider.isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification provider is unavailable"
            );
        }

        String cleanPlaceId = placeId.trim();
        String cleanSession = normalizeValidatedSessionToken(sessionToken);
        String providerKey = normalizeCacheSegment(suggestionProvider.providerName());
        String rawCatalogVersion = (divisionCatalog != null && divisionCatalog.metadata() != null)
                ? divisionCatalog.metadata().version()
                : null;
        String catalogVersion = normalizeCacheSegment(rawCatalogVersion);
        String cacheKey = "addr:detail:v2:" + providerKey + ":" + catalogVersion + ":" + cleanPlaceId;

        boolean terminateLiveSession = cleanSession != null
                && readFromCache("addr:sess:" + normalizeCacheSegment(cleanSession), new TypeReference<String>() {}) != null;

        GeocodeLocationResponse base = terminateLiveSession ? null : readFromCache(cacheKey, new TypeReference<>() {});
        if (base == null) {
            PlaceDetailResult detail = (cleanSession != null
                    ? suggestionProvider.getPlaceDetail(cleanPlaceId, provinceCode, wardCode, cleanSession)
                    : suggestionProvider.getPlaceDetail(cleanPlaceId, provinceCode, wardCode))
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND));

            if (terminateLiveSession) {
                deleteFromCache("addr:sess:" + normalizeCacheSegment(cleanSession));
            }

            base = GeocodeLocationResponse.builder()
                    .placeId(detail.placeId())
                    .formattedAddress(detail.formattedAddress())
                    .streetAddress(detail.streetAddress())
                    .ward(detail.wardName())
                    .province(detail.provinceName())
                    .provinceCode(detail.provinceCode())
                    .wardCode(detail.wardCode())
                    .country(detail.country() != null ? detail.country() : "Vietnam")
                    .latitude(detail.latitude())
                    .longitude(detail.longitude())
                    .precision(detail.precision() != null ? detail.precision().name() : AddressPrecision.UNKNOWN.name())
                    .authoritative(detail.authoritative())
                    .provider(detail.provider())
                    .hasStreetNumber(detail.hasStreetNumber())
                    .premiseType(detail.premiseType())
                    .viewport(detail.viewport())
                    .build();

            // Shared cache stores place detail ONLY; never store user-bound verification tokens in shared Redis entries.
            long boundedDetailTtl = Math.min(Math.max(properties.getPlaceDetailCacheTtlSeconds(), 1L), MAX_PLACE_DETAIL_CACHE_TTL_SECONDS);
            writeToCache(cacheKey, base, boundedDetailTtl);
        } else if (base.verificationToken() != null || base.pinConfirmationToken() != null || base.evidenceExpiresAt() != null) {
            base = copyWithTokens(base, base.provinceCode(), base.wardCode(), null, null, null, null, null, null, null, null, null);
        }

        return attachSignedEvidenceOrChallenge(
                base, actorId, normalizedPurpose, provinceCode, wardCode, addressDetail, rawCatalogVersion
        );
    }

    @Override
    public GeocodeLocationResponse verifyManualAddress(UUID actorId, ManualAddressVerifyRequest request) {
        if (actorId == null) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Authenticated user is required");
        }
        if (request == null) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Verification request payload is required");
        }
        AddressDetailPolicy.Assessment detailAssessment = AddressDetailPolicy.assess(request.addressDetail());
        if (!detailAssessment.isSafeOrEmpty()) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, detailAssessment.rejectionReason());
        }
        if (divisionCatalog == null || !divisionCatalog.isAuthoritative() || !suggestionProvider.isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification provider or administrative catalog is unavailable"
            );
        }

        String normalizedPurpose = AddressVerificationTokenService.normalizePurposeOrDefault(request.purpose());
        AdminProvince province = divisionCatalog.findProvince(request.provinceCode().trim())
                .orElseThrow(() -> new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH,
                        "Selected province code was not found in 2-level catalog"
                ));
        AdminWard ward = divisionCatalog.findWard(province.code(), request.wardCode().trim())
                .orElseThrow(() -> new BusinessException(
                        UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY,
                        "Selected ward code does not belong to " + province.name()
                ));

        String cleanStreet = request.streetAddress().trim();
        if (!AddressNormalizationUtils.hasMeaningfulStreetTokens(cleanStreet)) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED,
                    "Vui lòng nhập tên đường/ngõ hợp lệ trước khi xác minh"
            );
        }

        VerificationResult result = addressVerificationService.evaluateManualOrPlaceChallenge(new AddressVerificationCommand(
                mapPurposeToTargetType(normalizedPurpose),
                null,
                actorId,
                "VERIFY_MANUAL",
                province.code(),
                province.name(),
                ward.code(),
                ward.name(),
                cleanStreet,
                trimOrNull(request.addressDetail()),
                null,
                null,
                null,
                null,
                null,
                null,
                "Vietnam",
                null
        ));

        if (result.isVerified()) {
            String token = null;
            java.time.Instant expiresAt = null;
            if (tokenService.isSigningConfigured() && result.providerPlaceId() != null) {
                String fingerprint = CanonicalAddressFingerprint.compute(
                        "Vietnam",
                        result.provinceCode(),
                        result.wardCode(),
                        result.verifiedStreetAddress(),
                        trimOrNull(request.addressDetail()),
                        result.latitude(),
                        result.longitude(),
                        result.provider(),
                        result.providerPlaceId()
                );
                AddressVerificationTokenService.IssuedVerificationToken issued = tokenService.mintToken(
                        actorId,
                        normalizedPurpose,
                        result.provider(),
                        result.providerPlaceId(),
                        fingerprint,
                        result.catalogVersion()
                );
                token = issued.token();
                expiresAt = issued.expiresAt();
            }
            return GeocodeLocationResponse.builder()
                    .placeId(result.providerPlaceId())
                    .formattedAddress(result.formattedAddress())
                    .streetAddress(result.verifiedStreetAddress())
                    .ward(result.wardName())
                    .province(result.provinceName())
                    .provinceCode(result.provinceCode())
                    .wardCode(result.wardCode())
                    .country("Vietnam")
                    .latitude(result.latitude())
                    .longitude(result.longitude())
                    .precision(result.precision() != null ? result.precision().name() : AddressPrecision.UNKNOWN.name())
                    .authoritative(true)
                    .provider(result.provider())
                    .hasStreetNumber(true)
                    .premiseType("PREMISE")
                    .verificationToken(token)
                    .evidenceExpiresAt(expiresAt)
                    .verificationOutcome("VERIFIED")
                    .build();
        }

        if (result.needsPinConfirmation()) {
            PinConfirmationChallengeData ch = result.pinChallenge();
            return GeocodeLocationResponse.builder()
                    .placeId(result.providerPlaceId())
                    .formattedAddress(result.formattedAddress())
                    .streetAddress(cleanStreet)
                    .ward(result.wardName())
                    .province(result.provinceName())
                    .provinceCode(result.provinceCode())
                    .wardCode(result.wardCode())
                    .country("Vietnam")
                    .latitude(ch.suggestedLatitude())
                    .longitude(ch.suggestedLongitude())
                    .precision(result.precision() != null ? result.precision().name() : AddressPrecision.STREET.name())
                    .authoritative(true)
                    .provider(result.provider())
                    .verificationOutcome("NEEDS_PIN_CONFIRMATION")
                    .pinConfirmationToken(ch.pinConfirmationToken())
                    .evidenceExpiresAt(ch.expiresAt())
                    .suggestedLatitude(ch.suggestedLatitude())
                    .suggestedLongitude(ch.suggestedLongitude())
                    .maxPinDriftMeters(ch.maxPinDriftMeters())
                    .viewport(ch.viewport())
                    .reasonCode(ch.reasonCode())
                    .message("Địa chỉ nằm ở cấp đường/ngõ hoặc thiếu số nhà chính xác. Vui lòng xác nhận vị trí ghim trên bản đồ.")
                    .build();
        }

        throw new BusinessException(
                mapFailureReason(result.failureReason()),
                result.failureMessage() != null ? result.failureMessage() : "Không thể xác minh địa chỉ"
        );
    }

    private GeocodeLocationResponse attachSignedEvidenceOrChallenge(
            GeocodeLocationResponse base,
            UUID actorId,
            String normalizedPurpose,
            String hintProvinceCode,
            String hintWardCode,
            String addressDetail,
            String catalogVersion
    ) {
        if (divisionCatalog == null || !divisionCatalog.isAuthoritative() || catalogVersion == null
                || !Boolean.TRUE.equals(base.authoritative())
                || base.latitude() == null || base.longitude() == null) {
            return copyWithTokens(base, base.provinceCode(), base.wardCode(), null, null, null, null, null, null, null, null, null);
        }

        String providerProvInput = firstNonBlank(base.provinceCode(), base.province(), null);
        Optional<AdminProvince> provinceOpt = providerProvInput != null
                ? divisionCatalog.findProvince(providerProvInput)
                : Optional.empty();
        if (provinceOpt.isEmpty()) {
            return copyWithTokens(base, base.provinceCode(), base.wardCode(), null, null, null, null, null, null, null, null, null);
        }
        AdminProvince resolvedProvince = provinceOpt.get();

        if (hintProvinceCode != null && !hintProvinceCode.isBlank()) {
            Optional<AdminProvince> hintProv = divisionCatalog.findProvince(hintProvinceCode.trim());
            if (hintProv.isEmpty() || !hintProv.get().code().equalsIgnoreCase(resolvedProvince.code())) {
                return copyWithTokens(base, resolvedProvince.code(), base.wardCode(), null, null, null, null, null, null, null, null, null);
            }
        }

        String providerWardInput = firstNonBlank(base.wardCode(), base.ward(), null);
        Optional<AdminWard> wardOpt = providerWardInput != null
                ? divisionCatalog.findWard(resolvedProvince.code(), providerWardInput)
                : Optional.empty();
        AdminWard resolvedWard = wardOpt.orElse(null);

        if (hintWardCode != null && !hintWardCode.isBlank() && resolvedWard != null) {
            Optional<AdminWard> hintWard = divisionCatalog.findWard(resolvedProvince.code(), hintWardCode.trim());
            if (hintWard.isEmpty() || !hintWard.get().code().equalsIgnoreCase(resolvedWard.code())) {
                return copyWithTokens(base, resolvedProvince.code(), resolvedWard.code(), null, null, null, null, null, null, null, null, null);
            }
        }

        String finalWardCode = resolvedWard != null ? resolvedWard.code() : hintWardCode;
        AddressPrecision precision = parsePrecision(base.precision());
        boolean eligibleStrictAvt = resolvedWard != null
                && precision == AddressPrecision.ROOFTOP
                && Boolean.TRUE.equals(base.hasStreetNumber())
                && base.streetAddress() != null && !base.streetAddress().isBlank()
                && base.placeId() != null && !base.placeId().isBlank()
                && base.provider() != null && !base.provider().isBlank();

        if (actorId == null || !tokenService.isSigningConfigured()) {
            if (eligibleStrictAvt && properties.isRequireVerificationToken() && actorId != null) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Address verification signing secret is not configured"
                );
            }
            return copyWithTokens(base, resolvedProvince.code(), finalWardCode, null, null, null, null, null, null, null, null, null);
        }

        if (eligibleStrictAvt) {
            String fingerprint = CanonicalAddressFingerprint.compute(
                    base.country(),
                    resolvedProvince.code(),
                    resolvedWard.code(),
                    base.streetAddress(),
                    addressDetail,
                    base.latitude(),
                    base.longitude(),
                    base.provider(),
                    base.placeId()
            );
            AddressVerificationTokenService.IssuedVerificationToken issued = tokenService.mintToken(
                    actorId,
                    normalizedPurpose,
                    base.provider(),
                    base.placeId(),
                    fingerprint,
                    catalogVersion
            );
            return copyWithTokens(
                    base, resolvedProvince.code(), resolvedWard.code(),
                    issued.token(), issued.expiresAt(),
                    "VERIFIED", null, null, null, null, null, null
            );
        }

        // Non-premise / missing-ward suggestion in matching province -> issue PCT pin challenge
        boolean eligiblePinChallenge = (precision == AddressPrecision.RANGE_INTERPOLATED
                || precision == AddressPrecision.STREET
                || "POI_NO_NUMBER".equals(base.premiseType())
                || (resolvedWard == null && hintWardCode != null && !hintWardCode.isBlank()))
                && base.streetAddress() != null && !base.streetAddress().isBlank()
                && finalWardCode != null && !finalWardCode.isBlank();

        if (eligiblePinChallenge) {
            Optional<AdminWard> effectiveWardOpt = resolvedWard != null
                    ? Optional.of(resolvedWard)
                    : divisionCatalog.findWard(resolvedProvince.code(), finalWardCode.trim());
            if (effectiveWardOpt.isPresent()) {
                AdminWard effectiveWard = effectiveWardOpt.get();
                int maxDrift = precision == AddressPrecision.STREET || "POI_NO_NUMBER".equals(base.premiseType())
                        ? properties.getPinMaxDriftStreetMeters()
                        : properties.getPinMaxDriftPremiseMeters();
                String textFingerprint = CanonicalAddressFingerprint.computeTextOnly(
                        base.country(), resolvedProvince.code(), effectiveWard.code(),
                        base.streetAddress(), addressDetail
                );
                AddressVerificationTokenService.IssuedVerificationToken pct = tokenService.mintPinChallengeToken(
                        actorId,
                        normalizedPurpose,
                        base.provider(),
                        base.placeId(),
                        textFingerprint,
                        resolvedProvince.code(),
                        effectiveWard.code(),
                        base.latitude(),
                        base.longitude(),
                        maxDrift,
                        base.viewport(),
                        catalogVersion
                );
                return copyWithTokens(
                        base, resolvedProvince.code(), effectiveWard.code(),
                        null, pct.expiresAt(),
                        "NEEDS_PIN_CONFIRMATION", pct.token(),
                        base.latitude(), base.longitude(), maxDrift,
                        "PIN_CONFIRMATION_REQUIRED",
                        "Địa chỉ chưa có số nhà chính xác. Vui lòng xác nhận vị trí ghim trên bản đồ."
                );
            }
        }

        return copyWithTokens(base, resolvedProvince.code(), finalWardCode, null, null, null, null, null, null, null, null, null);
    }

    private static GeocodeLocationResponse copyWithTokens(
            GeocodeLocationResponse base,
            String provinceCode,
            String wardCode,
            String verificationToken,
            java.time.Instant expiresAt,
            String verificationOutcome,
            String pinConfirmationToken,
            BigDecimal suggestedLat,
            BigDecimal suggestedLng,
            Integer maxDriftMeters,
            String reasonCode,
            String message
    ) {
        return GeocodeLocationResponse.builder()
                .placeId(base.placeId())
                .formattedAddress(base.formattedAddress())
                .streetAddress(base.streetAddress())
                .ward(base.ward())
                .province(base.province())
                .provinceCode(provinceCode)
                .wardCode(wardCode)
                .country(base.country())
                .latitude(base.latitude())
                .longitude(base.longitude())
                .precision(base.precision())
                .authoritative(base.authoritative())
                .provider(base.provider())
                .hasStreetNumber(base.hasStreetNumber())
                .premiseType(base.premiseType())
                .viewport(base.viewport())
                .verificationToken(verificationToken)
                .evidenceExpiresAt(expiresAt)
                .verificationOutcome(verificationOutcome)
                .pinConfirmationToken(pinConfirmationToken)
                .suggestedLatitude(suggestedLat)
                .suggestedLongitude(suggestedLng)
                .maxPinDriftMeters(maxDriftMeters)
                .reasonCode(reasonCode)
                .message(message)
                .build();
    }

    private static String mapPurposeToTargetType(String purpose) {
        return switch (purpose) {
            case AddressVerificationTokenService.PURPOSE_STORE_REGISTRATION -> "STORE_REGISTRATION";
            case AddressVerificationTokenService.PURPOSE_SELLER_REGISTRATION -> "SELLER_REGISTRATION";
            default -> "USER_ADDRESS";
        };
    }

    private static UserErrorCode mapFailureReason(AddressFailureReason reason) {
        if (reason == null) {
            return UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND;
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

    private static AddressPrecision parsePrecision(String raw) {
        if (raw == null || raw.isBlank()) {
            return AddressPrecision.UNKNOWN;
        }
        try {
            return AddressPrecision.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return AddressPrecision.UNKNOWN;
        }
    }

    private static String firstNonBlank(String a, String b, String c) {
        if (a != null && !a.isBlank()) return a.trim();
        if (b != null && !b.isBlank()) return b.trim();
        if (c != null && !c.isBlank()) return c.trim();
        return null;
    }

    private String normalizeValidatedSessionToken(String rawSessionToken) {
        String clean = trimOrNull(rawSessionToken);
        if (clean == null) {
            return null;
        }
        if (!UUID_PATTERN.matcher(clean).matches()) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Invalid sessionToken UUID format");
        }
        return clean;
    }

    private void enforceSessionCallCap(String validSessionToken) {
        String raw = readFromCache("addr:sess:" + normalizeCacheSegment(validSessionToken), new TypeReference<String>() {});
        if (raw == null || raw.isBlank()) {
            return;
        }
        try {
            int count = Integer.parseInt(raw.trim());
            int cap = Math.max(1, properties.getMaxSessionAutocompleteCalls());
            if (count >= cap) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_RATE_LIMITED,
                        "Autocomplete session token request limit exceeded; please start a new session"
                );
            }
        } catch (NumberFormatException ignored) {
            // Backward-compatible with legacy "1" markers
        }
    }

    private void incrementSessionMarker(String validSessionToken) {
        String key = "addr:sess:" + normalizeCacheSegment(validSessionToken);
        int nextCount = 1;
        String raw = readFromCache(key, new TypeReference<String>() {});
        if (raw != null && !raw.isBlank()) {
            try {
                nextCount = Integer.parseInt(raw.trim()) + 1;
            } catch (NumberFormatException ignored) {
                nextCount = 2;
            }
        }
        writeToCache(key, String.valueOf(nextCount), SESSION_MARKER_TTL_SECONDS);
    }

    private static String trimOrNull(String v) {
        return (v != null && !v.isBlank()) ? v.trim() : null;
    }

    @Override
    public GeocodeLocationResponse reverseGeocode(double lat, double lng) {
        if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
        }
        BigDecimal scaledLat = BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP);
        BigDecimal scaledLng = BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP);

        // Reverse geocode alone can NEVER act as authoritative address verification proof.
        return GeocodeLocationResponse.builder()
                .placeId(null)
                .formattedAddress(scaledLat.toPlainString() + ", " + scaledLng.toPlainString())
                .streetAddress(null)
                .ward(null)
                .province(null)
                .country("Vietnam")
                .latitude(scaledLat)
                .longitude(scaledLng)
                .precision(AddressPrecision.APPROXIMATE.name())
                .authoritative(false)
                .provider("REVERSE_COORDINATES_UNVERIFIED")
                .hasStreetNumber(false)
                .premiseType(AddressPrecision.APPROXIMATE.name())
                .build();
    }

    private <T> T readFromCache(String key, TypeReference<T> typeRef) {
        if (redisTemplate == null) return null;
        try {
            String raw = redisTemplate.opsForValue().get(key);
            if (raw == null || raw.isBlank()) return null;
            return objectMapper.readValue(raw, typeRef);
        } catch (Exception ex) {
            log.debug("Cache read skipped for {}: {}", key, ex.getMessage());
            return null;
        }
    }

    private void writeToCache(String key, Object value, long ttlSeconds) {
        if (redisTemplate == null || ttlSeconds <= 0) return;
        try {
            redisTemplate.opsForValue().set(
                    key,
                    objectMapper.writeValueAsString(value),
                    Duration.ofSeconds(ttlSeconds)
            );
        } catch (Exception ex) {
            log.debug("Cache write skipped for {}: {}", key, ex.getMessage());
        }
    }

    private void deleteFromCache(String key) {
        if (redisTemplate == null) return;
        try {
            redisTemplate.delete(key);
        } catch (Exception ex) {
            log.debug("Cache delete skipped for {}: {}", key, ex.getMessage());
        }
    }

    private static String normalizeCacheSegment(String value) {
        if (value == null || value.isBlank()) {
            return "UNKNOWN";
        }
        return value.trim().replaceAll("[^A-Za-z0-9._-]", "_");
    }

    private static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
