package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressProviderAdapter;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Authoritative Google Places API (New) contract adapter.
 * Phase B2.1 hardening:
 * - Never classifies bare "establishment" as ROOFTOP without street_number + route.
 * - Never falls back to deprecated district level (administrative_area_level_2) as a ward.
 * - Never invents streetAddress by slicing formattedAddress when street components are absent.
 * - Distinguishes HTTP 404 (Optional.empty), 429 (USR_ADDRESS_RATE_LIMITED, no retry),
 *   401/403 (auth/config failure, never NOT_FOUND), and 5xx/timeouts (bounded retry then fail safely).
 */
@Slf4j
@Component
public class GooglePlacesAddressProvider implements AddressProviderAdapter {

    private static final String PROVIDER_NAME = AddressProviderType.GOOGLE_PLACES.name();

    private final AddressVerificationProperties properties;
    private final AdministrativeDivisionCatalog divisionCatalog;
    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    @Autowired
    public GooglePlacesAddressProvider(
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

    GooglePlacesAddressProvider(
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
        return AddressProviderType.GOOGLE_PLACES;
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
        return properties.getGooglePlacesApiKey() != null
                && !properties.getGooglePlacesApiKey().isBlank();
    }

    @Override
    public List<AddressSuggestion> suggest(AddressSuggestionQuery query) {
        if (!isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Google Places API key is not configured for address suggestions"
            );
        }
        if (query == null || query.query() == null || query.query().trim().length() < 2) {
            return List.of();
        }

        int safeLimit = Math.min(Math.max(query.limit(), 1), 10);
        StringBuilder inputBuilder = new StringBuilder(query.query().trim());
        if (query.wardName() != null && !query.wardName().isBlank()) {
            inputBuilder.append(", ").append(query.wardName().trim());
        }
        if (query.provinceName() != null && !query.provinceName().isBlank()) {
            inputBuilder.append(", ").append(query.provinceName().trim());
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("input", inputBuilder.toString());
        body.put("includedRegionCodes", List.of("VN"));
        body.put("languageCode", "vi");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Goog-Api-Key", properties.getGooglePlacesApiKey().trim());

        try {
            String payload = objectMapper.writeValueAsString(body);
            String url = trimTrailingSlash(properties.getGooglePlacesBaseUrl()) + "/places:autocomplete";
            ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                    log,
                    "Google Places",
                    "autocomplete",
                    properties.getMaxProviderRetries(),
                    false,
                    false,
                    () -> restTemplate.exchange(
                            url,
                            HttpMethod.POST,
                            new HttpEntity<>(payload, headers),
                            String.class
                    )
            );
            if (response == null) {
                return List.of();
            }
            JsonNode root = objectMapper.readTree(response.getBody() != null ? response.getBody() : "{}");
            JsonNode suggestions = root.path("suggestions");
            if (!suggestions.isArray()) {
                return List.of();
            }

            List<AddressSuggestion> out = new ArrayList<>();
            for (JsonNode node : suggestions) {
                JsonNode pred = node.path("placePrediction");
                if (pred.isMissingNode()) continue;
                String placeId = pred.path("placeId").asText("");
                if (placeId.isBlank()) continue;

                String description = pred.path("text").path("text").asText("");
                String mainText = pred.path("structuredFormat").path("mainText").path("text").asText(description);
                String secondaryText = pred.path("structuredFormat").path("secondaryText").path("text").asText("");

                AddressPrecision precision = inferNonPremisePrecision(pred.path("types"), true);
                out.add(new AddressSuggestion(
                        placeId,
                        description,
                        mainText,
                        secondaryText,
                        mainText,
                        query.wardCode(),
                        query.wardName(),
                        query.provinceCode(),
                        query.provinceName(),
                        null,
                        null,
                        precision,
                        PROVIDER_NAME,
                        true
                ));
                if (out.size() >= safeLimit) break;
            }
            return out;
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Google Places Autocomplete parsing failed: {}", ex.getClass().getSimpleName());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address suggestion provider is currently unavailable"
            );
        }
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
                    "Google Places API key is not configured for address verification"
            );
        }
        String sanitizedPlaceId = sanitizePlaceId(placeId);
        if (sanitizedPlaceId == null) {
            return Optional.empty();
        }

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Goog-Api-Key", properties.getGooglePlacesApiKey().trim());
        headers.set("X-Goog-FieldMask", "id,formattedAddress,location,addressComponents,types,primaryType");

        try {
            String url = trimTrailingSlash(properties.getGooglePlacesBaseUrl()) + "/places/" + sanitizedPlaceId + "?languageCode=vi";
            ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                    log,
                    "Google Places",
                    "place-detail",
                    properties.getMaxProviderRetries(),
                    true,
                    false,
                    () -> restTemplate.exchange(
                            url,
                            HttpMethod.GET,
                            new HttpEntity<>(headers),
                            String.class
                    )
            );
            if (response == null) {
                return Optional.empty();
            }

            JsonNode root = objectMapper.readTree(response.getBody() != null ? response.getBody() : "{}");
            String resolvedId = root.path("id").asText("");
            if (resolvedId.isBlank()) {
                return Optional.empty();
            }

            JsonNode locNode = root.path("location");
            if (!locNode.has("latitude") || !locNode.has("longitude")) {
                return Optional.empty();
            }
            BigDecimal lat = BigDecimal.valueOf(locNode.path("latitude").asDouble()).setScale(7, RoundingMode.HALF_UP);
            BigDecimal lng = BigDecimal.valueOf(locNode.path("longitude").asDouble()).setScale(7, RoundingMode.HALF_UP);

            String streetNumber = "";
            String route = "";
            String adminLevel3Ward = "";
            String sublocalityLevel1 = "";
            String provinceName = "";
            String country = "Vietnam";

            JsonNode components = root.path("addressComponents");
            if (components.isArray()) {
                for (JsonNode comp : components) {
                    String longText = comp.path("longText").asText("").trim();
                    if (longText.isBlank()) continue;
                    Set<String> types = extractTypeSet(comp.path("types"));
                    if (types.contains("street_number") && streetNumber.isBlank()) {
                        streetNumber = longText;
                    } else if (types.contains("route") && route.isBlank()) {
                        route = longText;
                    } else if (types.contains("administrative_area_level_3") && adminLevel3Ward.isBlank()) {
                        adminLevel3Ward = longText;
                    } else if (types.contains("sublocality_level_1") && sublocalityLevel1.isBlank()) {
                        sublocalityLevel1 = longText;
                    } else if (types.contains("administrative_area_level_1") && provinceName.isBlank()) {
                        provinceName = longText;
                    } else if (types.contains("country")) {
                        country = longText;
                    }
                    // Intentionally ignore administrative_area_level_2 (deprecated district level).
                }
            }

            String wardName = !adminLevel3Ward.isBlank() ? adminLevel3Ward : sublocalityLevel1;
            boolean hasStreetNumber = !streetNumber.isBlank();
            boolean hasRoute = !route.isBlank();

            // Never slice formattedAddress to fabricate a missing street component.
            String streetAddress = (hasStreetNumber && hasRoute)
                    ? (streetNumber + " " + route).trim()
                    : (hasRoute ? route : "");

            boolean catalogAuthoritative = divisionCatalog != null
                    && divisionCatalog.isAuthoritative()
                    && !divisionCatalog.isDegradedFallback();
            String resolvedProvinceCode = null;
            String canonicalProvinceName = provinceName;
            String resolvedWardCode = null;
            if (catalogAuthoritative && !provinceName.isBlank()) {
                Optional<AdminProvince> matchedProvince = divisionCatalog.findProvince(provinceName);
                resolvedProvinceCode = matchedProvince.map(AdminProvince::code).orElse(null);
                canonicalProvinceName = matchedProvince.map(AdminProvince::name).orElse(provinceName);
                if (resolvedProvinceCode != null && !wardName.isBlank()) {
                    resolvedWardCode = divisionCatalog.findWard(resolvedProvinceCode, wardName)
                            .map(AdminWard::code)
                            .orElse(null);
                }
            }

            Set<String> placeTypes = extractTypeSet(root.path("types"));
            boolean isEstablishment = placeTypes.contains("establishment") || placeTypes.contains("point_of_interest");
            AddressPrecision precision = resolvePlaceDetailPrecision(hasStreetNumber, hasRoute, root.path("types"));
            String premiseType = resolvePremiseType(hasStreetNumber, hasRoute, isEstablishment, precision);

            return Optional.of(new PlaceDetailResult(
                    resolvedId,
                    root.path("formattedAddress").asText(""),
                    streetAddress,
                    resolvedWardCode,
                    wardName,
                    resolvedProvinceCode,
                    canonicalProvinceName,
                    country,
                    lat,
                    lng,
                    precision,
                    PROVIDER_NAME,
                    true,
                    "google_places:" + resolvedId,
                    hasStreetNumber,
                    premiseType
            ));
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Google Places detail parsing failed: {}", ex.getClass().getSimpleName());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Unable to verify address place details with provider"
            );
        }
    }

    private static AddressPrecision resolvePlaceDetailPrecision(
            boolean hasStreetNumber,
            boolean hasRoute,
            JsonNode typesNode
    ) {
        if (hasStreetNumber && hasRoute) {
            return AddressPrecision.ROOFTOP;
        }
        if (hasRoute) {
            return AddressPrecision.STREET;
        }
        return inferNonPremisePrecision(typesNode, false);
    }

    private static AddressPrecision inferNonPremisePrecision(JsonNode typesNode, boolean allowSuggestionHint) {
        Set<String> types = extractTypeSet(typesNode);
        if (types.isEmpty()) {
            return AddressPrecision.UNKNOWN;
        }
        // Only treat explicit street_address hint on autocomplete preview; never blindly trust establishment as ROOFTOP.
        if (allowSuggestionHint
                && (types.contains("street_address") || types.contains("subpremise"))
                && !types.contains("establishment")) {
            return AddressPrecision.RANGE_INTERPOLATED;
        }
        if (types.contains("route") || types.contains("street_address")) {
            return AddressPrecision.STREET;
        }
        if (types.contains("administrative_area_level_3") || types.contains("sublocality_level_1")) {
            return AddressPrecision.WARD_CENTROID;
        }
        if (types.contains("administrative_area_level_1") || types.contains("locality")) {
            return AddressPrecision.PROVINCE_CENTROID;
        }
        return AddressPrecision.APPROXIMATE;
    }

    private static String resolvePremiseType(
            boolean hasStreetNumber,
            boolean hasRoute,
            boolean isEstablishment,
            AddressPrecision precision
    ) {
        if (hasStreetNumber && hasRoute) {
            return isEstablishment ? "POI_WITH_STREET" : "PREMISE";
        }
        if (isEstablishment) {
            return "POI_NO_NUMBER";
        }
        if (hasRoute) {
            return "STREET_ONLY";
        }
        if (precision == AddressPrecision.WARD_CENTROID || precision == AddressPrecision.PROVINCE_CENTROID) {
            return "ADMIN_CENTROID";
        }
        return "APPROXIMATE";
    }

    private static Set<String> extractTypeSet(JsonNode typesNode) {
        if (typesNode == null || !typesNode.isArray()) {
            return Set.of();
        }
        Set<String> types = new HashSet<>();
        typesNode.forEach(t -> {
            String val = t.asText("").trim();
            if (!val.isBlank()) {
                types.add(val);
            }
        });
        return types;
    }

    private static String sanitizePlaceId(String placeId) {
        if (placeId == null) {
            return null;
        }
        String trimmed = placeId.trim();
        if (trimmed.isBlank()
                || trimmed.contains("..")
                || trimmed.contains("/")
                || trimmed.contains("\\")
                || trimmed.contains("?")
                || trimmed.contains("#")
                || trimmed.contains("&")
                || trimmed.chars().anyMatch(Character::isWhitespace)) {
            return null;
        }
        return trimmed;
    }

    private static String trimTrailingSlash(String url) {
        if (url == null) return "";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
