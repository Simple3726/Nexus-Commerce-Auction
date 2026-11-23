package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressProviderAdapter;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.util.*;

/**
 * Offline-ready VIETMAP Maps API v4 adapter ({@code /api/autocomplete/v4} and {@code /api/place/v4}).
 *
 * <p>Design guarantees for Phase B2.2:
 * <ul>
 *   <li>Explicit opt-in via {@code nexus.address.verification.provider=VIETMAP} and {@code VIETMAP_API_KEY}.</li>
 *   <li>Defaults to 2-level administrative format ({@code display_type=1}) and never treats VIETMAP
 *       {@code city_id}/{@code ward_id} as official government or NEXUS codes.</li>
 *   <li>Never invents missing street components, never manufactures {@code ROOFTOP} precision, and
 *       never promotes Place v4 results to {@code VERIFIED} prior to B2.3 evidence policy &amp; B3 PostGIS.</li>
 *   <li>Never logs API keys or unredacted authenticated URLs.</li>
 * </ul>
 */
@Slf4j
@Component
public class VietmapV4AddressProvider implements AddressProviderAdapter {

    private static final String PROVIDER_NAME = AddressProviderType.VIETMAP.name();

    private final AddressVerificationProperties properties;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    @Autowired
    public VietmapV4AddressProvider(
            AddressVerificationProperties properties,
            AdministrativeDivisionCatalog divisionCatalog
    ) {
        this.properties = properties;
        this.divisionCatalog = divisionCatalog;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Math.max(500, properties.getConnectTimeoutMs()));
        factory.setReadTimeout(Math.max(1000, properties.getReadTimeoutMs()));
        this.restTemplate = new RestTemplate(factory);
        this.objectMapper = new ObjectMapper();
    }

    VietmapV4AddressProvider(
            AddressVerificationProperties properties,
            AdministrativeDivisionCatalog divisionCatalog,
            RestTemplate restTemplate
    ) {
        this.properties = properties;
        this.divisionCatalog = divisionCatalog;
        this.restTemplate = restTemplate;
        this.objectMapper = new ObjectMapper();
    }

    @Override
    public AddressProviderType providerType() {
        return AddressProviderType.VIETMAP;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isAuthoritative() {
        return true;
    }

    @Override
    public boolean isAvailable() {
        return properties.getVietmapApiKey() != null
                && !properties.getVietmapApiKey().isBlank();
    }

    @Override
    public List<AddressSuggestion> suggest(AddressSuggestionQuery query) {
        if (!isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "VIETMAP API key is not configured for address suggestions"
            );
        }
        if (query == null || query.query() == null || query.query().trim().length() < 2) {
            return List.of();
        }
        String cleanQuery = query.query().trim();
        if (cleanQuery.length() > 200) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Query must not exceed 200 characters");
        }

        int safeLimit = Math.min(Math.max(query.limit(), 1), 10);
        String searchText = buildScopedSearchText(cleanQuery, query.wardName(), query.provinceName());

        UriComponentsBuilder uriBuilder = UriComponentsBuilder
                .fromUriString(trimTrailingSlash(properties.getVietmapBaseUrl()))
                .path("/api/autocomplete/v4")
                .queryParam("apikey", properties.getVietmapApiKey().trim())
                .queryParam("text", searchText)
                .queryParam("display_type", properties.getVietmapDisplayType());

        if (query.biasLatitude() != null && query.biasLongitude() != null) {
            uriBuilder.queryParam("focus", query.biasLatitude() + "," + query.biasLongitude());
        }

        URI requestUri = uriBuilder.build().encode().toUri();

        ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                log,
                "VIETMAP v4",
                "autocomplete",
                properties.getMaxProviderRetries(),
                false,
                true,
                () -> restTemplate.exchange(requestUri, HttpMethod.GET, null, String.class)
        );

        String body = response != null && response.getBody() != null ? response.getBody() : "[]";
        final JsonNode root;
        try {
            root = objectMapper.readTree(body);
        } catch (JsonProcessingException ex) {
            log.warn("VIETMAP v4 autocomplete returned malformed JSON ({})", ex.getClass().getSimpleName());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address suggestion provider returned invalid response"
            );
        }

        if (!root.isArray()) {
            log.warn("VIETMAP v4 autocomplete expected JSON array but got {}", root.getNodeType());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address suggestion provider returned unexpected response format"
            );
        }

        boolean catalogUsable = isCatalogAuthoritative();
        List<AddressSuggestion> results = new ArrayList<>();

        for (JsonNode item : root) {
            if (!item.isObject()) continue;
            String refId = sanitizeRefId(textOrEmpty(item, "ref_id"));
            if (refId == null) continue;

            String display = textOrEmpty(item, "display");
            String name = textOrEmpty(item, "name");
            String address = textOrEmpty(item, "address");
            if (display.isBlank() && name.isBlank()) continue;

            BoundaryExtraction boundaries = extractBoundaries(item.path("boundaries"));
            Optional<AdminProvince> provinceMatch = (catalogUsable && !boundaries.hasLegacyDistrict)
                    ? resolveUnambiguousProvince(boundaries.provinceCandidates())
                    : Optional.empty();

            Optional<AdminWard> wardMatch = (catalogUsable && !boundaries.hasLegacyDistrict && provinceMatch.isPresent())
                    ? resolveUnambiguousWard(provinceMatch.get().code(), boundaries.wardCandidates())
                    : Optional.empty();

            boolean provinceMatchesExpected = query.provinceCode() == null || query.provinceCode().isBlank()
                    || (provinceMatch.isPresent() && provinceMatch.get().code().equalsIgnoreCase(query.provinceCode().trim()));
            boolean wardMatchesExpected = query.wardCode() == null || query.wardCode().isBlank()
                    || (wardMatch.isPresent() && wardMatch.get().code().equalsIgnoreCase(query.wardCode().trim()));

            String resolvedProvCode = provinceMatch.map(AdminProvince::code).orElse(null);
            String resolvedProvName = provinceMatch.map(AdminProvince::name).orElse(boundaries.rawProvinceName);
            String resolvedWardCode = wardMatch.map(AdminWard::code).orElse(null);
            String resolvedWardName = wardMatch.map(AdminWard::name).orElse(boundaries.rawWardName);

            boolean itemAuthoritative = !boundaries.hasLegacyDistrict
                    && provinceMatch.isPresent()
                    && wardMatch.isPresent()
                    && provinceMatchesExpected
                    && wardMatchesExpected;

            results.add(new AddressSuggestion(
                    refId,
                    !display.isBlank() ? display : name,
                    !name.isBlank() ? name : display,
                    address,
                    name,
                    resolvedWardCode,
                    resolvedWardName,
                    resolvedProvCode,
                    resolvedProvName,
                    null,
                    null,
                    AddressPrecision.UNKNOWN,
                    PROVIDER_NAME,
                    itemAuthoritative
            ));

            if (results.size() >= safeLimit) {
                break;
            }
        }
        return results;
    }

    @Override
    public Optional<PlaceDetailResult> getPlaceDetail(
            String placeId,
            String expectedProvinceCode,
            String expectedWardCode
    ) {
        if (!isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "VIETMAP API key is not configured for address verification"
            );
        }
        String sanitizedRefId = sanitizeRefId(placeId);
        if (sanitizedRefId == null) {
            return Optional.empty();
        }

        URI requestUri = UriComponentsBuilder
                .fromUriString(trimTrailingSlash(properties.getVietmapBaseUrl()))
                .path("/api/place/v4")
                .queryParam("apikey", properties.getVietmapApiKey().trim())
                .queryParam("refid", sanitizedRefId)
                .build()
                .encode()
                .toUri();

        ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                log,
                "VIETMAP v4",
                "place-detail",
                properties.getMaxProviderRetries(),
                true,
                true,
                () -> restTemplate.exchange(requestUri, HttpMethod.GET, null, String.class)
        );
        if (response == null) {
            return Optional.empty();
        }

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return Optional.empty();
        }

        final JsonNode root;
        try {
            root = objectMapper.readTree(body);
        } catch (JsonProcessingException ex) {
            log.warn("VIETMAP v4 place-detail returned malformed JSON ({})", ex.getClass().getSimpleName());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification provider returned invalid response"
            );
        }

        if (!root.isObject()) {
            log.warn("VIETMAP v4 place-detail expected JSON object but got {}", root.getNodeType());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification provider returned unexpected response format"
            );
        }

        BigDecimal lat = parseValidCoordinate(root.path("lat"), -90.0, 90.0);
        BigDecimal lng = parseValidCoordinate(root.path("lng"), -180.0, 180.0);
        if (lat == null || lng == null || (lat.compareTo(BigDecimal.ZERO) == 0 && lng.compareTo(BigDecimal.ZERO) == 0)) {
            return Optional.empty();
        }

        String display = textOrEmpty(root, "display");
        String poiName = textOrEmpty(root, "name");
        String hsNum = textOrEmpty(root, "hs_num");
        String street = textOrEmpty(root, "street");
        String cityName = textOrEmpty(root, "city");
        int districtId = root.path("district_id").isNumber() ? root.path("district_id").asInt(0) : 0;
        String districtName = textOrEmpty(root, "district");
        String wardName = textOrEmpty(root, "ward");

        boolean isLegacyThreeLevel = (districtId != 0) || !districtName.isBlank();
        boolean hasHouseNumber = !hsNum.isBlank();
        boolean hasStreet = !street.isBlank();
        boolean hasPoiName = !poiName.isBlank();

        // Construct street address strictly from documented structured components; never slice display.
        String streetAddress = (hasHouseNumber && hasStreet)
                ? (hsNum + " " + street).trim()
                : (hasStreet ? street : "");

        boolean catalogUsable = isCatalogAuthoritative() && !isLegacyThreeLevel;
        Optional<AdminProvince> provinceMatch = (catalogUsable && !cityName.isBlank())
                ? resolveUnambiguousProvince(List.of(cityName))
                : Optional.empty();
        Optional<AdminWard> wardMatch = (catalogUsable && provinceMatch.isPresent() && !wardName.isBlank())
                ? resolveUnambiguousWard(provinceMatch.get().code(), List.of(wardName))
                : Optional.empty();

        String resolvedProvinceCode = provinceMatch.map(AdminProvince::code).orElse(null);
        String canonicalProvinceName = provinceMatch.map(AdminProvince::name).orElse(cityName);
        String resolvedWardCode = wardMatch.map(AdminWard::code).orElse(null);
        String canonicalWardName = wardMatch.map(AdminWard::name).orElse(wardName);

        // Conservative precision: VIETMAP Place v4 does not report a Google-equivalent ROOFTOP signal.
        // Never manufacture ROOFTOP or promote to VERIFIED during B2.2.
        final AddressPrecision precision;
        final String premiseType;
        final boolean authoritative;

        if (isLegacyThreeLevel) {
            precision = AddressPrecision.UNKNOWN;
            premiseType = "LEGACY_THREE_LEVEL_UNSUPPORTED";
            authoritative = false;
        } else if (hasHouseNumber && hasStreet) {
            precision = AddressPrecision.UNKNOWN;
            premiseType = hasPoiName ? "POI_WITH_STREET" : "PREMISE";
            authoritative = !cityName.isBlank() && !wardName.isBlank();
        } else if (hasPoiName) {
            precision = hasStreet ? AddressPrecision.STREET : AddressPrecision.APPROXIMATE;
            premiseType = hasStreet ? "POI_WITH_STREET_ONLY" : "POI_NO_NUMBER";
            authoritative = !cityName.isBlank() && !wardName.isBlank();
        } else if (hasStreet) {
            precision = AddressPrecision.STREET;
            premiseType = "STREET_ONLY";
            authoritative = !cityName.isBlank() && !wardName.isBlank();
        } else {
            precision = !wardName.isBlank()
                    ? AddressPrecision.WARD_CENTROID
                    : (!cityName.isBlank() ? AddressPrecision.PROVINCE_CENTROID : AddressPrecision.APPROXIMATE);
            premiseType = !wardName.isBlank() ? "ADMIN_CENTROID" : "APPROXIMATE";
            authoritative = false;
        }

        return Optional.of(new PlaceDetailResult(
                sanitizedRefId,
                display,
                streetAddress,
                resolvedWardCode,
                canonicalWardName,
                resolvedProvinceCode,
                canonicalProvinceName,
                "Vietnam",
                lat,
                lng,
                precision,
                PROVIDER_NAME,
                authoritative,
                "vietmap_v4:" + sanitizedRefId,
                hasHouseNumber,
                premiseType
        ));
    }

    private boolean isCatalogAuthoritative() {
        return divisionCatalog != null
                && divisionCatalog.isAuthoritative()
                && !divisionCatalog.isDegradedFallback();
    }

    private Optional<AdminProvince> resolveUnambiguousProvince(List<String> candidates) {
        if (candidates == null || candidates.isEmpty()) {
            return Optional.empty();
        }
        List<AdminProvince> allProvinces = divisionCatalog.listProvinces();
        if (allProvinces == null || allProvinces.isEmpty()) {
            return Optional.empty();
        }

        for (String candidate : candidates) {
            if (candidate == null || candidate.isBlank()) continue;
            String raw = candidate.trim();
            String normTarget = AddressNormalizationUtils.normalizeAdminName(raw);
            if (normTarget.isEmpty()) continue;

            List<AdminProvince> matches = new ArrayList<>();
            for (AdminProvince prov : allProvinces) {
                if (prov.name().equalsIgnoreCase(raw)
                        || AddressNormalizationUtils.normalizeAdminName(prov.name()).equals(normTarget)
                        || matchesAnyAlias(prov.aliases(), raw, normTarget)) {
                    matches.add(prov);
                }
            }
            if (matches.size() == 1) {
                return Optional.of(matches.get(0));
            }
            if (matches.size() > 1) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private Optional<AdminWard> resolveUnambiguousWard(String provinceCode, List<String> candidates) {
        if (provinceCode == null || provinceCode.isBlank() || candidates == null || candidates.isEmpty()) {
            return Optional.empty();
        }
        List<AdminWard> wards = divisionCatalog.listWardsByProvince(provinceCode);
        if (wards == null || wards.isEmpty()) {
            return Optional.empty();
        }

        for (String candidate : candidates) {
            if (candidate == null || candidate.isBlank()) continue;
            String raw = candidate.trim();

            // 1. Prefer exact full-name matches (including prefix, e.g. "Phường 1" vs "Xã 1").
            List<AdminWard> exactMatches = new ArrayList<>();
            for (AdminWard ward : wards) {
                if (ward.name().equalsIgnoreCase(raw)
                        || (ward.aliases() != null && ward.aliases().stream().anyMatch(a -> a.equalsIgnoreCase(raw)))) {
                    exactMatches.add(ward);
                }
            }
            if (exactMatches.size() == 1) {
                return Optional.of(exactMatches.get(0));
            }
            if (exactMatches.size() > 1) {
                return Optional.empty();
            }

            // 2. Fall back to normalized name matching only when unambiguous inside this province.
            String normTarget = AddressNormalizationUtils.normalizeAdminName(raw);
            if (normTarget.isEmpty()) continue;

            List<AdminWard> normalizedMatches = new ArrayList<>();
            for (AdminWard ward : wards) {
                if (AddressNormalizationUtils.normalizeAdminName(ward.name()).equals(normTarget)
                        || matchesAnyAlias(ward.aliases(), raw, normTarget)) {
                    normalizedMatches.add(ward);
                }
            }
            if (normalizedMatches.size() == 1) {
                return Optional.of(normalizedMatches.get(0));
            }
            if (normalizedMatches.size() > 1) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private static boolean matchesAnyAlias(List<String> aliases, String raw, String normTarget) {
        if (aliases == null || aliases.isEmpty()) {
            return false;
        }
        for (String alias : aliases) {
            if (alias == null || alias.isBlank()) continue;
            if (alias.equalsIgnoreCase(raw)
                    || (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(alias).equals(normTarget))) {
                return true;
            }
        }
        return false;
    }

    private static BoundaryExtraction extractBoundaries(JsonNode boundariesNode) {
        if (boundariesNode == null || !boundariesNode.isArray()) {
            return new BoundaryExtraction(false, "", "", List.of(), List.of());
        }
        boolean hasLegacyDistrict = false;
        String rawProvince = "";
        String rawWard = "";
        List<String> provCandidates = new ArrayList<>();
        List<String> wardCandidates = new ArrayList<>();

        for (JsonNode b : boundariesNode) {
            if (!b.isObject() || !b.path("type").isNumber()) continue;
            int type = b.path("type").asInt(-1);
            String fullName = textOrEmpty(b, "full_name");
            String name = textOrEmpty(b, "name");
            String prefix = textOrEmpty(b, "prefix");
            String combined = !fullName.isBlank()
                    ? fullName
                    : (!prefix.isBlank() && !name.isBlank() ? prefix + " " + name : name);

            if (type == 0) {
                if (rawProvince.isBlank()) rawProvince = combined;
                if (!fullName.isBlank()) provCandidates.add(fullName);
                if (!combined.isBlank() && !combined.equals(fullName)) provCandidates.add(combined);
                if (!name.isBlank()) provCandidates.add(name);
            } else if (type == 1) {
                hasLegacyDistrict = true;
            } else if (type == 2) {
                if (rawWard.isBlank()) rawWard = combined;
                if (!fullName.isBlank()) wardCandidates.add(fullName);
                if (!combined.isBlank() && !combined.equals(fullName)) wardCandidates.add(combined);
                if (!name.isBlank()) wardCandidates.add(name);
            }
        }
        return new BoundaryExtraction(hasLegacyDistrict, rawProvince, rawWard, provCandidates, wardCandidates);
    }

    private record BoundaryExtraction(
            boolean hasLegacyDistrict,
            String rawProvinceName,
            String rawWardName,
            List<String> provinceCandidates,
            List<String> wardCandidates
    ) {}

    private static String buildScopedSearchText(String cleanQuery, String wardName, String provinceName) {
        String lowerQuery = cleanQuery.toLowerCase(Locale.ROOT);
        StringBuilder sb = new StringBuilder(cleanQuery);
        if (wardName != null && !wardName.isBlank()) {
            String cleanWard = wardName.trim();
            if (!lowerQuery.contains(cleanWard.toLowerCase(Locale.ROOT))) {
                sb.append(", ").append(cleanWard);
            }
        }
        if (provinceName != null && !provinceName.isBlank()) {
            String cleanProv = provinceName.trim();
            if (!lowerQuery.contains(cleanProv.toLowerCase(Locale.ROOT))) {
                sb.append(", ").append(cleanProv);
            }
        }
        return sb.toString();
    }

    private static BigDecimal parseValidCoordinate(JsonNode node, double min, double max) {
        if (node == null || !node.isNumber()) {
            return null;
        }
        double value = node.asDouble(Double.NaN);
        if (!Double.isFinite(value) || value < min || value > max) {
            return null;
        }
        return BigDecimal.valueOf(value).setScale(7, RoundingMode.HALF_UP);
    }

    private static String textOrEmpty(JsonNode node, String field) {
        if (node == null || node.isMissingNode()) {
            return "";
        }
        JsonNode child = node.path(field);
        return child.isValueNode() && !child.isNull() ? child.asText("").trim() : "";
    }

    private static String sanitizeRefId(String refId) {
        if (refId == null) {
            return null;
        }
        String trimmed = refId.trim();
        if (trimmed.isBlank()
                || trimmed.contains("..")
                || trimmed.contains("\\")
                || trimmed.contains("?")
                || trimmed.contains("#")
                || trimmed.contains("&")
                || trimmed.chars().anyMatch(ch -> Character.isWhitespace(ch) || Character.isISOControl(ch))) {
            return null;
        }
        return trimmed;
    }

    private static String trimTrailingSlash(String url) {
        if (url == null) return "";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
