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
import org.springframework.web.util.UriComponentsBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Authoritative Google Places API (New) and Google Geocoding API adapter.
 *
 * <p>Guarantees:</p>
 * <ul>
 *   <li>Supports Places API (New) session tokens on Autocomplete and Place Details.</li>
 *   <li>Uses the Essentials Place Details field mask (omitting {@code primaryType}) including {@code viewport}.</li>
 *   <li>Never classifies bare {@code establishment} or administrative centroids as {@code ROOFTOP}.</li>
 *   <li>Ignores deprecated {@code administrative_area_level_2} district components.</li>
 *   <li>Handles Google Geocoding {@code ZERO_RESULTS}, {@code OVER_QUERY_LIMIT}, {@code REQUEST_DENIED},
 *       {@code partial_match}, and multi-candidate dispersion fail-closed.</li>
 * </ul>
 */
@Slf4j
@Component
public class GooglePlacesAddressProvider implements AddressProviderAdapter {

    private static final String PROVIDER_NAME = AddressProviderType.GOOGLE_PLACES.name();
    private static final String PLACE_DETAILS_ESSENTIALS_FIELDS =
            "id,formattedAddress,location,viewport,addressComponents,types";
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final double MULTI_CANDIDATE_AMBIGUITY_METERS = 1500.0;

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
        String validSessionToken = sanitizeSessionToken(query.sessionToken());
        if (validSessionToken != null) {
            body.put("sessionToken", validSessionToken);
        }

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
        return getPlaceDetail(placeId, expectedProvinceCode, expectedWardCode, null);
    }

    @Override
    public Optional<PlaceDetailResult> getPlaceDetail(
            String placeId,
            String expectedProvinceCode,
            String expectedWardCode,
            String sessionToken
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
        headers.set("X-Goog-FieldMask", PLACE_DETAILS_ESSENTIALS_FIELDS);

        try {
            StringBuilder url = new StringBuilder(trimTrailingSlash(properties.getGooglePlacesBaseUrl()))
                    .append("/places/")
                    .append(sanitizedPlaceId)
                    .append("?languageCode=vi");
            String validSessionToken = sanitizeSessionToken(sessionToken);
            if (validSessionToken != null) {
                url.append("&sessionToken=")
                        .append(URLEncoder.encode(validSessionToken, StandardCharsets.UTF_8));
            }
            String finalUrl = url.toString();

            ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                    log,
                    "Google Places",
                    "place-detail",
                    properties.getMaxProviderRetries(),
                    true,
                    false,
                    () -> restTemplate.exchange(
                            finalUrl,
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

            ParsedComponents parsed = parseAddressComponents(root.path("addressComponents"), true);
            GeoBoundingBox viewport = parseViewport(root.path("viewport"), true);

            Set<String> placeTypes = extractTypeSet(root.path("types"));
            boolean isEstablishment = placeTypes.contains("establishment") || placeTypes.contains("point_of_interest");
            AddressPrecision precision = resolvePlaceDetailPrecision(parsed.hasStreetNumber(), parsed.hasRoute(), root.path("types"));
            String premiseType = resolvePremiseType(parsed.hasStreetNumber(), parsed.hasRoute(), isEstablishment, precision);

            return Optional.of(new PlaceDetailResult(
                    resolvedId,
                    root.path("formattedAddress").asText(""),
                    parsed.streetAddress(),
                    parsed.resolvedWardCode(),
                    parsed.wardName(),
                    parsed.resolvedProvinceCode(),
                    parsed.canonicalProvinceName(),
                    parsed.country(),
                    lat,
                    lng,
                    precision,
                    PROVIDER_NAME,
                    true,
                    "google_places:" + resolvedId,
                    parsed.hasStreetNumber(),
                    premiseType,
                    viewport,
                    false,
                    1,
                    false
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

    @Override
    public Optional<PlaceDetailResult> geocodeManualAddress(
            String streetAddress,
            String wardName,
            String provinceName,
            String expectedProvinceCode,
            String expectedWardCode
    ) {
        if (!isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Google Geocoding API key is not configured for manual address verification"
            );
        }
        if (streetAddress == null || streetAddress.isBlank()) {
            return Optional.empty();
        }

        List<String> parts = new ArrayList<>();
        parts.add(streetAddress.trim());
        if (wardName != null && !wardName.isBlank()) {
            parts.add(wardName.trim());
        }
        if (provinceName != null && !provinceName.isBlank()) {
            parts.add(provinceName.trim());
        }
        parts.add("Vietnam");
        String query = String.join(", ", parts);

        URI uri = UriComponentsBuilder.fromHttpUrl(trimTrailingSlash(properties.getGoogleGeocodingBaseUrl()))
                .queryParam("address", query)
                .queryParam("components", "country:VN")
                .queryParam("language", "vi")
                .queryParam("key", properties.getGooglePlacesApiKey().trim())
                .build()
                .encode(StandardCharsets.UTF_8)
                .toUri();

        return executeGeocodingRequest("geocode", uri, expectedProvinceCode);
    }

    @Override
    public Optional<PlaceDetailResult> reverseGeocodeCoordinates(BigDecimal latitude, BigDecimal longitude) {
        if (!isAvailable()) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Google Geocoding API key is not configured for coordinate verification"
            );
        }
        if (latitude == null || longitude == null) {
            return Optional.empty();
        }
        String latLng = latitude.setScale(7, RoundingMode.HALF_UP).toPlainString()
                + "," + longitude.setScale(7, RoundingMode.HALF_UP).toPlainString();

        URI uri = UriComponentsBuilder.fromHttpUrl(trimTrailingSlash(properties.getGoogleGeocodingBaseUrl()))
                .queryParam("latlng", latLng)
                .queryParam("language", "vi")
                .queryParam("key", properties.getGooglePlacesApiKey().trim())
                .build()
                .encode(StandardCharsets.UTF_8)
                .toUri();

        return executeGeocodingRequest("reverse-geocode", uri, null);
    }

    private Optional<PlaceDetailResult> executeGeocodingRequest(
            String operation,
            URI uri,
            String expectedProvinceCode
    ) {
        try {
            ResponseEntity<String> response = AddressProviderHttpExecutor.execute(
                    log,
                    "Google Geocoding",
                    operation,
                    properties.getMaxProviderRetries(),
                    false,
                    false,
                    () -> restTemplate.exchange(uri, HttpMethod.GET, HttpEntity.EMPTY, String.class)
            );
            if (response == null) {
                return Optional.empty();
            }

            JsonNode root = objectMapper.readTree(response.getBody() != null ? response.getBody() : "{}");
            String status = root.path("status").asText("");
            if ("ZERO_RESULTS".equalsIgnoreCase(status) || "INVALID_REQUEST".equalsIgnoreCase(status)) {
                return Optional.empty();
            }
            if ("OVER_DAILY_LIMIT".equalsIgnoreCase(status) || "OVER_QUERY_LIMIT".equalsIgnoreCase(status)) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_RATE_LIMITED,
                        "Google Geocoding rate limit or daily quota exceeded"
                );
            }
            if ("REQUEST_DENIED".equalsIgnoreCase(status)) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Google Geocoding API request denied (check API key or Geocoding API enablement)"
                );
            }
            if (!"OK".equalsIgnoreCase(status)) {
                throw new BusinessException(
                        UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                        "Google Geocoding returned status: " + status
                );
            }

            JsonNode results = root.path("results");
            if (!results.isArray() || results.isEmpty()) {
                return Optional.empty();
            }

            List<PlaceDetailResult> parsedCandidates = new ArrayList<>();
            for (JsonNode node : results) {
                parseGeocodingCandidate(node).ifPresent(parsedCandidates::add);
            }
            if (parsedCandidates.isEmpty()) {
                return Optional.empty();
            }

            PlaceDetailResult selected = parsedCandidates.get(0);
            int relevantCount = parsedCandidates.size();
            boolean ambiguousWide = false;

            if (parsedCandidates.size() > 1) {
                List<PlaceDetailResult> sameProvinceCandidates = expectedProvinceCode != null && !expectedProvinceCode.isBlank()
                        ? parsedCandidates.stream()
                                .filter(c -> expectedProvinceCode.equalsIgnoreCase(c.provinceCode()))
                                .toList()
                        : parsedCandidates;

                if (!sameProvinceCandidates.isEmpty()) {
                    selected = sameProvinceCandidates.get(0);
                    relevantCount = sameProvinceCandidates.size();
                    double maxSpreadMeters = computeMaxSpreadMeters(sameProvinceCandidates);
                    ambiguousWide = sameProvinceCandidates.size() > 1 && maxSpreadMeters > MULTI_CANDIDATE_AMBIGUITY_METERS;
                }
            }

            return Optional.of(new PlaceDetailResult(
                    selected.placeId(),
                    selected.formattedAddress(),
                    selected.streetAddress(),
                    selected.wardCode(),
                    selected.wardName(),
                    selected.provinceCode(),
                    selected.provinceName(),
                    selected.country(),
                    selected.latitude(),
                    selected.longitude(),
                    selected.precision(),
                    selected.provider(),
                    selected.authoritative(),
                    selected.providerReference(),
                    selected.hasStreetNumber(),
                    selected.premiseType(),
                    selected.viewport(),
                    selected.partialMatch(),
                    relevantCount,
                    ambiguousWide
            ));
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Google Geocoding {} parsing failed: {}", operation, ex.getClass().getSimpleName());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address geocoding provider is currently unavailable"
            );
        }
    }

    private Optional<PlaceDetailResult> parseGeocodingCandidate(JsonNode candidate) {
        JsonNode locNode = candidate.path("geometry").path("location");
        if (!locNode.has("lat") || !locNode.has("lng")) {
            return Optional.empty();
        }
        BigDecimal lat = BigDecimal.valueOf(locNode.path("lat").asDouble()).setScale(7, RoundingMode.HALF_UP);
        BigDecimal lng = BigDecimal.valueOf(locNode.path("lng").asDouble()).setScale(7, RoundingMode.HALF_UP);

        String placeId = candidate.path("place_id").asText("");
        String formattedAddress = candidate.path("formatted_address").asText("");
        boolean partialMatch = candidate.path("partial_match").asBoolean(false);
        String locationType = candidate.path("geometry").path("location_type").asText("APPROXIMATE");

        ParsedComponents parsed = parseAddressComponents(candidate.path("address_components"), false);
        JsonNode viewportNode = candidate.path("geometry").has("viewport")
                ? candidate.path("geometry").path("viewport")
                : candidate.path("geometry").path("bounds");
        GeoBoundingBox viewport = parseViewport(viewportNode, false);

        Set<String> types = extractTypeSet(candidate.path("types"));
        boolean isEstablishment = types.contains("establishment") || types.contains("point_of_interest");
        AddressPrecision precision = resolveGeocodingPrecision(
                locationType,
                parsed.hasStreetNumber(),
                parsed.hasRoute(),
                parsed.hasWardComponent(),
                parsed.hasProvinceComponent()
        );
        String premiseType = resolvePremiseType(parsed.hasStreetNumber(), parsed.hasRoute(), isEstablishment, precision);
        String refId = !placeId.isBlank() ? placeId : ("geocode:" + lat.toPlainString() + "," + lng.toPlainString());

        return Optional.of(new PlaceDetailResult(
                !placeId.isBlank() ? placeId : null,
                formattedAddress,
                parsed.streetAddress(),
                parsed.resolvedWardCode(),
                parsed.wardName(),
                parsed.resolvedProvinceCode(),
                parsed.canonicalProvinceName(),
                parsed.country(),
                lat,
                lng,
                precision,
                PROVIDER_NAME,
                true,
                "google_geocoding:" + refId,
                parsed.hasStreetNumber(),
                premiseType,
                viewport,
                partialMatch,
                1,
                false
        ));
    }

    private ParsedComponents parseAddressComponents(JsonNode components, boolean placesNewSchema) {
        String streetNumber = "";
        String route = "";
        String adminLevel3Ward = "";
        String sublocalityLevel1 = "";
        String provinceName = "";
        String country = "Vietnam";

        if (components != null && components.isArray()) {
            String textField = placesNewSchema ? "longText" : "long_name";
            for (JsonNode comp : components) {
                String text = comp.path(textField).asText("").trim();
                if (text.isBlank()) {
                    continue;
                }
                Set<String> types = extractTypeSet(comp.path("types"));
                if (types.contains("street_number") && streetNumber.isBlank()) {
                    streetNumber = text;
                } else if (types.contains("route") && route.isBlank()) {
                    route = text;
                } else if (types.contains("administrative_area_level_3") && adminLevel3Ward.isBlank()) {
                    adminLevel3Ward = text;
                } else if (types.contains("sublocality_level_1") && sublocalityLevel1.isBlank()) {
                    sublocalityLevel1 = text;
                } else if (types.contains("administrative_area_level_1") && provinceName.isBlank()) {
                    provinceName = text;
                } else if (types.contains("country")) {
                    country = text;
                }
                // Intentionally ignore administrative_area_level_2 (deprecated district level).
            }
        }

        String wardName = !adminLevel3Ward.isBlank() ? adminLevel3Ward : sublocalityLevel1;
        boolean hasStreetNumber = !streetNumber.isBlank();
        boolean hasRoute = !route.isBlank();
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

        return new ParsedComponents(
                streetAddress,
                hasStreetNumber,
                hasRoute,
                !wardName.isBlank(),
                !provinceName.isBlank(),
                wardName,
                resolvedWardCode,
                canonicalProvinceName,
                resolvedProvinceCode,
                country
        );
    }

    private static GeoBoundingBox parseViewport(JsonNode viewportNode, boolean placesNewSchema) {
        if (viewportNode == null || viewportNode.isMissingNode() || viewportNode.isNull()) {
            return null;
        }
        JsonNode lowNode = viewportNode.path(placesNewSchema ? "low" : "southwest");
        JsonNode highNode = viewportNode.path(placesNewSchema ? "high" : "northeast");
        String latKey = placesNewSchema ? "latitude" : "lat";
        String lngKey = placesNewSchema ? "longitude" : "lng";

        if (!lowNode.has(latKey) || !lowNode.has(lngKey) || !highNode.has(latKey) || !highNode.has(lngKey)) {
            return null;
        }
        GeoBoundingBox box = new GeoBoundingBox(
                BigDecimal.valueOf(lowNode.path(latKey).asDouble()).setScale(7, RoundingMode.HALF_UP),
                BigDecimal.valueOf(lowNode.path(lngKey).asDouble()).setScale(7, RoundingMode.HALF_UP),
                BigDecimal.valueOf(highNode.path(latKey).asDouble()).setScale(7, RoundingMode.HALF_UP),
                BigDecimal.valueOf(highNode.path(lngKey).asDouble()).setScale(7, RoundingMode.HALF_UP)
        );
        return box.isValid() ? box : null;
    }

    private static AddressPrecision resolveGeocodingPrecision(
            String locationType,
            boolean hasStreetNumber,
            boolean hasRoute,
            boolean hasWard,
            boolean hasProvince
    ) {
        String upper = locationType != null ? locationType.toUpperCase(Locale.ROOT) : "APPROXIMATE";
        return switch (upper) {
            case "ROOFTOP" -> (hasStreetNumber && hasRoute)
                    ? AddressPrecision.ROOFTOP
                    : (hasRoute ? AddressPrecision.STREET : AddressPrecision.APPROXIMATE);
            case "RANGE_INTERPOLATED" -> hasRoute ? AddressPrecision.RANGE_INTERPOLATED : AddressPrecision.APPROXIMATE;
            case "GEOMETRIC_CENTER" -> hasRoute
                    ? AddressPrecision.STREET
                    : (hasWard ? AddressPrecision.WARD_CENTROID : AddressPrecision.APPROXIMATE);
            default -> hasWard
                    ? AddressPrecision.WARD_CENTROID
                    : (hasProvince ? AddressPrecision.PROVINCE_CENTROID : AddressPrecision.APPROXIMATE);
        };
    }

    private static double computeMaxSpreadMeters(List<PlaceDetailResult> candidates) {
        if (candidates.size() < 2) {
            return 0.0;
        }
        PlaceDetailResult anchor = candidates.get(0);
        double max = 0.0;
        for (int i = 1; i < candidates.size(); i++) {
            double dist = AddressNormalizationUtils.haversineMeters(
                    anchor.latitude(), anchor.longitude(),
                    candidates.get(i).latitude(), candidates.get(i).longitude()
            );
            if (dist > max) {
                max = dist;
            }
        }
        return max;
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

    private static String sanitizeSessionToken(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        return UUID_PATTERN.matcher(trimmed).matches() ? trimmed : null;
    }

    private static String trimTrailingSlash(String url) {
        if (url == null) return "";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private record ParsedComponents(
            String streetAddress,
            boolean hasStreetNumber,
            boolean hasRoute,
            boolean hasWardComponent,
            boolean hasProvinceComponent,
            String wardName,
            String resolvedWardCode,
            String canonicalProvinceName,
            String resolvedProvinceCode,
            String country
    ) {
    }
}
