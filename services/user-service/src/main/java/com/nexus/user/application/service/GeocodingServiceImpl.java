package com.nexus.user.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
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

/**
 * Backend suggestion & place-detail service backed by pluggable AddressSuggestionProvider.
 * Never returns curated/synthetic/OSM fallback results as authoritative verification evidence.
 */
@Slf4j
@Service
public class GeocodingServiceImpl implements GeocodingService {

    private final AddressSuggestionProvider suggestionProvider;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final AddressVerificationProperties properties;
    private final StringRedisTemplate redisTemplate;
    private final AddressVerificationTokenService tokenService;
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
                new AddressVerificationTokenService(properties)
        );
    }

    @Autowired
    public GeocodingServiceImpl(
            AddressSuggestionProvider suggestionProvider,
            AdministrativeDivisionCatalog divisionCatalog,
            AddressVerificationProperties properties,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) AddressVerificationTokenService tokenService
    ) {
        this.suggestionProvider = suggestionProvider;
        this.divisionCatalog = divisionCatalog;
        this.properties = properties;
        this.redisTemplate = redisTemplate;
        this.tokenService = tokenService != null ? tokenService : new AddressVerificationTokenService(properties);
    }

    @Override
    public List<GeocodeSuggestionResponse> autocomplete(String query, Double lat, Double lng, int limit) {
        return autocomplete(query, null, null, null, null, lat, lng, limit);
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
                safeLimit
        ));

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
            writeToCache(cacheKey, mapped, properties.getSuggestionCacheTtlSeconds());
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
        return getPlaceDetail(actorId, purpose, placeId, provinceCode, wardCode, null, lat, lng);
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
        String providerKey = normalizeCacheSegment(suggestionProvider.providerName());
        String rawCatalogVersion = (divisionCatalog != null && divisionCatalog.metadata() != null)
                ? divisionCatalog.metadata().version()
                : null;
        String catalogVersion = normalizeCacheSegment(rawCatalogVersion);
        String cacheKey = "addr:detail:v2:" + providerKey + ":" + catalogVersion + ":" + cleanPlaceId;

        GeocodeLocationResponse base = readFromCache(cacheKey, new TypeReference<>() {});
        if (base == null) {
            PlaceDetailResult detail = suggestionProvider.getPlaceDetail(cleanPlaceId, provinceCode, wardCode)
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND));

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
                    .build();

            // Shared cache stores place detail ONLY; never store user-bound verification tokens in shared Redis entries.
            writeToCache(cacheKey, base, properties.getPlaceDetailCacheTtlSeconds());
        } else if (base.verificationToken() != null || base.evidenceExpiresAt() != null) {
            base = copyWithoutToken(base, base.provinceCode(), base.wardCode(), null, null);
        }

        return attachSignedEvidenceIfEligible(
                base, actorId, normalizedPurpose, provinceCode, wardCode, addressDetail, rawCatalogVersion
        );
    }

    private GeocodeLocationResponse attachSignedEvidenceIfEligible(
            GeocodeLocationResponse base,
            UUID actorId,
            String normalizedPurpose,
            String hintProvinceCode,
            String hintWardCode,
            String addressDetail,
            String catalogVersion
    ) {
        AddressPrecision precision = parsePrecision(base.precision());
        boolean eligiblePlace = Boolean.TRUE.equals(base.authoritative())
                && precision.isAcceptableForVerification()
                && Boolean.TRUE.equals(base.hasStreetNumber())
                && base.streetAddress() != null && !base.streetAddress().isBlank()
                && base.latitude() != null
                && base.longitude() != null
                && base.placeId() != null && !base.placeId().isBlank()
                && base.provider() != null && !base.provider().isBlank();

        if (!eligiblePlace || divisionCatalog == null || !divisionCatalog.isAuthoritative() || catalogVersion == null) {
            return copyWithoutToken(base, base.provinceCode(), base.wardCode(), null, null);
        }

        // Resolve ONLY from authoritative provider fields (never synthesize from client hint params).
        String providerProvInput = firstNonBlank(base.provinceCode(), base.province(), null);
        Optional<AdminProvince> provinceOpt = providerProvInput != null
                ? divisionCatalog.findProvince(providerProvInput)
                : Optional.empty();
        if (provinceOpt.isEmpty()) {
            return copyWithoutToken(base, base.provinceCode(), base.wardCode(), null, null);
        }
        AdminProvince resolvedProvince = provinceOpt.get();

        String providerWardInput = firstNonBlank(base.wardCode(), base.ward(), null);
        Optional<AdminWard> wardOpt = providerWardInput != null
                ? divisionCatalog.findWard(resolvedProvince.code(), providerWardInput)
                : Optional.empty();
        if (wardOpt.isEmpty()) {
            return copyWithoutToken(base, resolvedProvince.code(), base.wardCode(), null, null);
        }
        AdminWard resolvedWard = wardOpt.get();

        // Client hints may constrain selection, never override or conflict with provider admin divisions.
        if (hintProvinceCode != null && !hintProvinceCode.isBlank()) {
            Optional<AdminProvince> hintProv = divisionCatalog.findProvince(hintProvinceCode.trim());
            if (hintProv.isEmpty() || !hintProv.get().code().equalsIgnoreCase(resolvedProvince.code())) {
                return copyWithoutToken(base, resolvedProvince.code(), resolvedWard.code(), null, null);
            }
        }
        if (hintWardCode != null && !hintWardCode.isBlank()) {
            Optional<AdminWard> hintWard = divisionCatalog.findWard(resolvedProvince.code(), hintWardCode.trim());
            if (hintWard.isEmpty() || !hintWard.get().code().equalsIgnoreCase(resolvedWard.code())) {
                return copyWithoutToken(base, resolvedProvince.code(), resolvedWard.code(), null, null);
            }
        }

        if (actorId == null) {
            return copyWithoutToken(base, resolvedProvince.code(), resolvedWard.code(), null, null);
        }

        if (!tokenService.isSigningConfigured()) {
            if (properties.isRequireVerificationToken()) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Address verification signing secret is not configured"
                );
            }
            return copyWithoutToken(base, resolvedProvince.code(), resolvedWard.code(), null, null);
        }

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

        return copyWithoutToken(
                base,
                resolvedProvince.code(),
                resolvedWard.code(),
                issued.token(),
                issued.expiresAt()
        );
    }

    private static GeocodeLocationResponse copyWithoutToken(
            GeocodeLocationResponse base,
            String provinceCode,
            String wardCode,
            String token,
            java.time.Instant expiresAt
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
                .verificationToken(token)
                .evidenceExpiresAt(expiresAt)
                .build();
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
