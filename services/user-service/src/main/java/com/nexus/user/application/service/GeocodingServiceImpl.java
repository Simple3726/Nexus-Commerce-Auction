package com.nexus.user.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

@Slf4j
@Service
public class GeocodingServiceImpl implements GeocodingService {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final StringRedisTemplate redisTemplate;

    @Value("${nexus.geocoding.goong-api-key:}")
    private String goongApiKey = "";

    @Value("${nexus.geocoding.goong-base-url:https://rsapi.goong.io}")
    private String goongBaseUrl = "https://rsapi.goong.io";

    @Value("${nexus.geocoding.nominatim-base-url:https://nominatim.openstreetmap.org}")
    private String nominatimBaseUrl = "https://nominatim.openstreetmap.org";

    @Value("${nexus.geocoding.photon-base-url:https://photon.komoot.io}")
    private String photonBaseUrl = "https://photon.komoot.io";

    @Value("${nexus.geocoding.arcgis-base-url:https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer}")
    private String arcgisBaseUrl = "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer";

    @Value("${nexus.geocoding.cache-ttl-seconds:86400}")
    private long cacheTtlSeconds = 86400L;

    private static final List<GeocodeLocationResponse> CURATED_VN_LOCATIONS = List.of(
            GeocodeLocationResponse.builder()
                    .placeId("vn-hcm-ben-thanh")
                    .formattedAddress("Chợ Bến Thành, Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                    .streetAddress("Đường Lê Lợi")
                    .ward("Phường Bến Thành")
                    .province("Thành phố Hồ Chí Minh")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(10.7725100))
                    .longitude(BigDecimal.valueOf(106.6980200))
                    .provider("OSM")
                    .build(),
            GeocodeLocationResponse.builder()
                    .placeId("vn-hcm-nguyen-hue")
                    .formattedAddress("68 Đường Nguyễn Huệ, Phường Bến Nghé, Thành phố Hồ Chí Minh")
                    .streetAddress("68 Đường Nguyễn Huệ")
                    .ward("Phường Bến Nghé")
                    .province("Thành phố Hồ Chí Minh")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(10.7743800))
                    .longitude(BigDecimal.valueOf(106.7034900))
                    .provider("OSM")
                    .build(),
            GeocodeLocationResponse.builder()
                    .placeId("vn-hcm-fpt-town")
                    .formattedAddress("Lô E2a-7, Đường D1, Khu Công nghệ cao, Phường Long Thạnh Mỹ, Thành phố Hồ Chí Minh")
                    .streetAddress("Lô E2a-7, Đường D1, Khu Công nghệ cao")
                    .ward("Phường Long Thạnh Mỹ")
                    .province("Thành phố Hồ Chí Minh")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(10.8411276))
                    .longitude(BigDecimal.valueOf(106.8098830))
                    .provider("OSM")
                    .build(),
            GeocodeLocationResponse.builder()
                    .placeId("vn-hn-hoan-kiem")
                    .formattedAddress("Số 1 Đinh Tiên Hoàng, Phường Hàng Trống, Thành phố Hà Nội")
                    .streetAddress("Số 1 Đinh Tiên Hoàng")
                    .ward("Phường Hàng Trống")
                    .province("Thành phố Hà Nội")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(21.0285110))
                    .longitude(BigDecimal.valueOf(105.8544440))
                    .provider("OSM")
                    .build(),
            GeocodeLocationResponse.builder()
                    .placeId("vn-hn-fpt-hoa-lac")
                    .formattedAddress("Khu Công nghệ cao Hòa Lạc, Km29 Đại lộ Thăng Long, Xã Thạch Hòa, Thành phố Hà Nội")
                    .streetAddress("Km29 Đại lộ Thăng Long, Khu Công nghệ cao Hòa Lạc")
                    .ward("Xã Thạch Hòa")
                    .province("Thành phố Hà Nội")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(21.0124167))
                    .longitude(BigDecimal.valueOf(105.5252892))
                    .provider("OSM")
                    .build(),
            GeocodeLocationResponse.builder()
                    .placeId("vn-dn-hai-chau")
                    .formattedAddress("24 Trần Phú, Phường Thạch Thang, Thành phố Đà Nẵng")
                    .streetAddress("24 Trần Phú")
                    .ward("Phường Thạch Thang")
                    .province("Thành phố Đà Nẵng")
                    .country("Vietnam")
                    .latitude(BigDecimal.valueOf(16.0776470))
                    .longitude(BigDecimal.valueOf(108.2227490))
                    .provider("OSM")
                    .build()
    );

    @Autowired
    public GeocodingServiceImpl(RestTemplate restTemplate,
                                @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.restTemplate = restTemplate;
        this.objectMapper = new ObjectMapper();
        this.redisTemplate = redisTemplate;
    }

    @Override
    public List<GeocodeSuggestionResponse> autocomplete(String query, Double lat, Double lng, int limit) {
        if (query == null || query.trim().length() < 2) {
            return Collections.emptyList();
        }
        String cleanQuery = query.trim();
        int safeLimit = Math.min(Math.max(limit, 1), 10);
        String cacheKey = "geo:auto:" + cleanQuery.toLowerCase(Locale.ROOT) + ":" + safeLimit;

        List<GeocodeSuggestionResponse> cached = readFromCache(cacheKey, new TypeReference<>() {});
        if (cached != null && !cached.isEmpty()) {
            return cached;
        }

        List<GeocodeSuggestionResponse> results = Collections.emptyList();

        if (hasGoongKey()) {
            try {
                results = autocompleteWithGoong(cleanQuery, lat, lng, safeLimit);
            } catch (Exception e) {
                log.warn("Goong Autocomplete failed for query '{}', falling back to Nominatim: {}", cleanQuery, e.getMessage());
            }
        }

        if (results.isEmpty()) {
            try {
                results = autocompleteWithPhoton(cleanQuery, lat, lng, safeLimit);
            } catch (Exception e) {
                log.warn("Photon Autocomplete failed for query '{}', falling back to ArcGIS: {}", cleanQuery, e.getMessage());
            }
        }

        if (results.isEmpty()) {
            try {
                results = autocompleteWithArcGis(cleanQuery, lat, lng, safeLimit);
            } catch (Exception e) {
                log.warn("ArcGIS Autocomplete failed for query '{}', falling back to Nominatim: {}", cleanQuery, e.getMessage());
            }
        }

        if (results.isEmpty()) {
            try {
                results = autocompleteWithNominatim(cleanQuery, safeLimit);
            } catch (Exception e) {
                log.warn("Nominatim Autocomplete failed for query '{}', using curated fallback: {}", cleanQuery, e.getMessage());
            }
        }

        if (results.isEmpty()) {
            results = autocompleteWithCuratedFallback(cleanQuery, safeLimit);
        }

        if (!results.isEmpty()) {
            writeToCache(cacheKey, results);
        }

        return results;
    }

    @Override
    public GeocodeLocationResponse getPlaceDetail(String placeId, Double lat, Double lng) {
        if (placeId == null || placeId.isBlank()) {
            if (lat != null && lng != null) {
                return reverseGeocode(lat, lng);
            }
            throw new BusinessException(UserErrorCode.USR_GEOCODING_ERROR, "Place ID is required");
        }

        String cleanPlaceId = placeId.trim();
        String cacheKey = "geo:detail:" + cleanPlaceId;

        GeocodeLocationResponse cached = readFromCache(cacheKey, new TypeReference<>() {});
        if (cached != null) {
            return cached;
        }

        // Check curated fallback IDs first
        for (GeocodeLocationResponse loc : CURATED_VN_LOCATIONS) {
            if (loc.placeId().equalsIgnoreCase(cleanPlaceId)) {
                return loc;
            }
        }

        // If placeId encodes coordinates directly (e.g. osm:10.7769,106.7009)
        if (cleanPlaceId.startsWith("osm:")) {
            String[] parts = cleanPlaceId.substring(4).split(",");
            if (parts.length == 2) {
                try {
                    double parsedLat = Double.parseDouble(parts[0]);
                    double parsedLng = Double.parseDouble(parts[1]);
                    return reverseGeocode(parsedLat, parsedLng);
                } catch (NumberFormatException ignored) {
                }
            }
        }

        if (hasGoongKey()) {
            try {
                GeocodeLocationResponse detail = placeDetailWithGoong(cleanPlaceId);
                if (detail != null) {
                    writeToCache(cacheKey, detail);
                    return detail;
                }
            } catch (Exception e) {
                log.warn("Goong Place Detail failed for placeId '{}': {}", cleanPlaceId, e.getMessage());
            }
        }

        if (lat != null && lng != null) {
            return reverseGeocode(lat, lng);
        }

        return CURATED_VN_LOCATIONS.get(0);
    }

    @Override
    public GeocodeLocationResponse reverseGeocode(double lat, double lng) {
        if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
        }

        BigDecimal roundedLat = BigDecimal.valueOf(lat).setScale(5, RoundingMode.HALF_UP);
        BigDecimal roundedLng = BigDecimal.valueOf(lng).setScale(5, RoundingMode.HALF_UP);
        String cacheKey = "geo:rev:" + roundedLat.toPlainString() + ":" + roundedLng.toPlainString();

        GeocodeLocationResponse cached = readFromCache(cacheKey, new TypeReference<>() {});
        if (cached != null) {
            return cached;
        }

        GeocodeLocationResponse result = null;

        if (hasGoongKey()) {
            try {
                result = reverseWithGoong(lat, lng);
            } catch (Exception e) {
                log.warn("Goong Reverse Geocoding failed for ({}, {}), falling back to Nominatim: {}", lat, lng, e.getMessage());
            }
        }

        if (result == null) {
            try {
                result = reverseWithPhoton(lat, lng);
            } catch (Exception e) {
                log.warn("Photon Reverse Geocoding failed for ({}, {}), falling back to ArcGIS: {}", lat, lng, e.getMessage());
            }
        }

        if (result == null) {
            try {
                result = reverseWithArcGis(lat, lng);
            } catch (Exception e) {
                log.warn("ArcGIS Reverse Geocoding failed for ({}, {}), falling back to Nominatim: {}", lat, lng, e.getMessage());
            }
        }

        if (result == null) {
            try {
                result = reverseWithNominatim(lat, lng);
            } catch (Exception e) {
                log.warn("Nominatim Reverse Geocoding failed for ({}, {}), using nearest curated fallback: {}", lat, lng, e.getMessage());
            }
        }

        if (result == null) {
            result = nearestCuratedFallback(lat, lng);
        }

        writeToCache(cacheKey, result);
        return result;
    }

    private boolean hasGoongKey() {
        return goongApiKey != null && !goongApiKey.isBlank();
    }

    private List<GeocodeSuggestionResponse> autocompleteWithGoong(String query, Double lat, Double lng, int limit) throws Exception {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(goongBaseUrl + "/Place/AutoComplete")
                .queryParam("api_key", goongApiKey.trim())
                .queryParam("input", query)
                .queryParam("limit", limit);

        if (lat != null && lng != null) {
            builder.queryParam("location", lat + "," + lng);
        }

        URI uri = builder.encode(StandardCharsets.UTF_8).build().toUri();
        String body = restTemplate.getForObject(uri, String.class);
        if (body == null || body.isBlank()) {
            return Collections.emptyList();
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode predictions = root.path("predictions");
        if (!predictions.isArray()) {
            return Collections.emptyList();
        }

        List<GeocodeSuggestionResponse> list = new ArrayList<>();
        for (JsonNode node : predictions) {
            String placeId = node.path("place_id").asText("");
            String description = node.path("description").asText("");
            String mainText = node.path("structured_formatting").path("main_text").asText(description);
            String secondaryText = node.path("structured_formatting").path("secondary_text").asText("");
            String province = normalizeProvinceName(node.path("compound").path("province").asText(""));
            String commune = node.path("compound").path("commune").asText("");
            String district = node.path("compound").path("district").asText("");
            String ward = !commune.isBlank() ? commune : district;

            if (province.isBlank()) {
                ParsedAddressParts parsed = parseVietnameseAddress(description);
                province = parsed.province();
                if (ward.isBlank()) ward = parsed.ward();
            }

            list.add(GeocodeSuggestionResponse.builder()
                    .placeId(placeId)
                    .description(description)
                    .mainText(mainText)
                    .secondaryText(secondaryText)
                    .province(province)
                    .ward(ward)
                    .streetAddress(mainText)
                    .provider("GOONG")
                    .build());
        }
        return list;
    }

    private GeocodeLocationResponse placeDetailWithGoong(String placeId) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(goongBaseUrl + "/Place/Detail")
                .queryParam("api_key", goongApiKey.trim())
                .queryParam("place_id", placeId)
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        String body = restTemplate.getForObject(uri, String.class);
        if (body == null || body.isBlank()) {
            return null;
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode result = root.path("result");
        if (result.isMissingNode() || result.isNull()) {
            return null;
        }

        String formattedAddress = result.path("formatted_address").asText("");
        String name = result.path("name").asText("");
        JsonNode loc = result.path("geometry").path("location");
        BigDecimal lat = loc.has("lat") ? BigDecimal.valueOf(loc.path("lat").asDouble()).setScale(7, RoundingMode.HALF_UP) : null;
        BigDecimal lng = loc.has("lng") ? BigDecimal.valueOf(loc.path("lng").asDouble()).setScale(7, RoundingMode.HALF_UP) : null;

        String province = normalizeProvinceName(result.path("compound").path("province").asText(""));
        String commune = result.path("compound").path("commune").asText("");
        String district = result.path("compound").path("district").asText("");
        String ward = !commune.isBlank() ? commune : district;

        ParsedAddressParts parsed = parseVietnameseAddress(formattedAddress);
        if (province.isBlank()) province = parsed.province();
        if (ward.isBlank()) ward = parsed.ward();
        String street = !name.isBlank() ? name : parsed.streetAddress();

        return GeocodeLocationResponse.builder()
                .placeId(placeId)
                .formattedAddress(formattedAddress)
                .streetAddress(street)
                .ward(ward)
                .province(province)
                .country("Vietnam")
                .latitude(lat)
                .longitude(lng)
                .provider("GOONG")
                .build();
    }

    private GeocodeLocationResponse reverseWithGoong(double lat, double lng) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(goongBaseUrl + "/Geocode")
                .queryParam("api_key", goongApiKey.trim())
                .queryParam("latlng", lat + "," + lng)
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        String body = restTemplate.getForObject(uri, String.class);
        if (body == null || body.isBlank()) {
            return null;
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode results = root.path("results");
        if (!results.isArray() || results.isEmpty()) {
            return null;
        }

        JsonNode first = results.get(0);
        String placeId = first.path("place_id").asText("");
        String formattedAddress = first.path("formatted_address").asText("");
        String name = first.path("name").asText("");
        String province = normalizeProvinceName(first.path("compound").path("province").asText(""));
        String commune = first.path("compound").path("commune").asText("");
        String district = first.path("compound").path("district").asText("");
        String ward = !commune.isBlank() ? commune : district;

        ParsedAddressParts parsed = parseVietnameseAddress(formattedAddress);
        if (province.isBlank()) province = parsed.province();
        if (ward.isBlank()) ward = parsed.ward();
        String street = !name.isBlank() ? name : parsed.streetAddress();

        return GeocodeLocationResponse.builder()
                .placeId(placeId)
                .formattedAddress(formattedAddress)
                .streetAddress(street)
                .ward(ward)
                .province(province)
                .country("Vietnam")
                .latitude(BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP))
                .longitude(BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP))
                .provider("GOONG")
                .build();
    }

    private List<GeocodeSuggestionResponse> autocompleteWithPhoton(String query, Double lat, Double lng, int limit) throws Exception {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(photonBaseUrl + "/api/")
                .queryParam("q", query + ", Vietnam")
                .queryParam("limit", limit);
        if (lat != null && lng != null) {
            builder.queryParam("lat", lat).queryParam("lon", lng);
        } else {
            builder.queryParam("lat", 10.7769).queryParam("lon", 106.7009);
        }

        URI uri = builder.encode(StandardCharsets.UTF_8).build().toUri();
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return Collections.emptyList();
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode features = root.path("features");
        if (!features.isArray() || features.isEmpty()) {
            return Collections.emptyList();
        }

        List<GeocodeSuggestionResponse> suggestions = new ArrayList<>();
        for (JsonNode feature : features) {
            JsonNode coords = feature.path("geometry").path("coordinates");
            if (!coords.isArray() || coords.size() < 2) continue;

            double itemLng = coords.get(0).asDouble(0.0);
            double itemLat = coords.get(1).asDouble(0.0);
            JsonNode props = feature.path("properties");

            String name = props.path("name").asText("");
            String houseNumber = props.path("housenumber").asText("");
            String streetName = props.path("street").asText("");
            String district = firstNonBlank(props.path("district").asText(""), props.path("locality").asText(""), props.path("suburb").asText(""));
            String city = firstNonBlank(props.path("city").asText(""), props.path("state").asText(""), props.path("county").asText(""));
            String province = normalizeProvinceName(city);

            String street = (!houseNumber.isBlank() && !streetName.isBlank())
                    ? houseNumber + " " + streetName
                    : firstNonBlank(streetName, name, query);
            String fullDesc = String.join(", ",
                    List.of(street, district, province, "Việt Nam").stream().filter(s -> s != null && !s.isBlank()).toList());

            BigDecimal latBd = BigDecimal.valueOf(itemLat).setScale(7, RoundingMode.HALF_UP);
            BigDecimal lngBd = BigDecimal.valueOf(itemLng).setScale(7, RoundingMode.HALF_UP);

            suggestions.add(GeocodeSuggestionResponse.builder()
                    .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                    .description(fullDesc)
                    .mainText(street)
                    .secondaryText(firstNonBlank(String.join(", ", List.of(district, province).stream().filter(s -> !s.isBlank()).toList()), fullDesc))
                    .province(province)
                    .ward(district)
                    .streetAddress(street)
                    .latitude(latBd)
                    .longitude(lngBd)
                    .provider("PHOTON")
                    .build());
        }
        return suggestions;
    }

    private GeocodeLocationResponse reverseWithPhoton(double lat, double lng) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(photonBaseUrl + "/reverse")
                .queryParam("lat", lat)
                .queryParam("lon", lng)
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return null;
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode features = root.path("features");
        if (!features.isArray() || features.isEmpty()) {
            return null;
        }

        JsonNode props = features.get(0).path("properties");
        String name = props.path("name").asText("");
        String houseNumber = props.path("housenumber").asText("");
        String streetName = props.path("street").asText("");
        String ward = firstNonBlank(props.path("district").asText(""), props.path("locality").asText(""), props.path("suburb").asText(""));
        String province = normalizeProvinceName(firstNonBlank(props.path("city").asText(""), props.path("state").asText(""), props.path("county").asText("")));
        String street = (!houseNumber.isBlank() && !streetName.isBlank())
                ? houseNumber + " " + streetName
                : firstNonBlank(streetName, name);
        String formatted = String.join(", ",
                List.of(street, ward, province).stream().filter(s -> s != null && !s.isBlank()).toList());

        BigDecimal latBd = BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP);
        BigDecimal lngBd = BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP);

        return GeocodeLocationResponse.builder()
                .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                .formattedAddress(formatted)
                .streetAddress(street)
                .ward(ward)
                .province(province)
                .country("Vietnam")
                .latitude(latBd)
                .longitude(lngBd)
                .provider("PHOTON")
                .build();
    }

    private List<GeocodeSuggestionResponse> autocompleteWithArcGis(String query, Double lat, Double lng, int limit) throws Exception {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(arcgisBaseUrl + "/findAddressCandidates")
                .queryParam("SingleLine", query)
                .queryParam("countryCode", "VNM")
                .queryParam("outFields", "Match_addr,StAddr,Nbrhd,District,City,Region")
                .queryParam("maxLocations", limit)
                .queryParam("f", "pjson");
        if (lat != null && lng != null) {
            builder.queryParam("location", lng + "," + lat);
        }

        URI uri = builder.encode(StandardCharsets.UTF_8).build().toUri();
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return Collections.emptyList();
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            return Collections.emptyList();
        }

        List<GeocodeSuggestionResponse> list = new ArrayList<>();
        for (JsonNode cand : candidates) {
            String address = cand.path("address").asText("");
            JsonNode loc = cand.path("location");
            double itemLng = loc.path("x").asDouble(0.0);
            double itemLat = loc.path("y").asDouble(0.0);
            JsonNode attrs = cand.path("attributes");

            String province = normalizeProvinceName(firstNonBlank(attrs.path("Region").asText(""), attrs.path("City").asText("")));
            String ward = firstNonBlank(attrs.path("Nbrhd").asText(""), attrs.path("District").asText(""));
            String street = firstNonBlank(attrs.path("StAddr").asText(""), address.split(",")[0].trim());

            ParsedAddressParts parsed = parseVietnameseAddress(address);
            if (province.isBlank()) province = parsed.province();
            if (ward.isBlank()) ward = parsed.ward();

            BigDecimal latBd = BigDecimal.valueOf(itemLat).setScale(7, RoundingMode.HALF_UP);
            BigDecimal lngBd = BigDecimal.valueOf(itemLng).setScale(7, RoundingMode.HALF_UP);

            list.add(GeocodeSuggestionResponse.builder()
                    .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                    .description(address)
                    .mainText(street)
                    .secondaryText(firstNonBlank(String.join(", ", List.of(ward, province).stream().filter(s -> !s.isBlank()).toList()), address))
                    .province(province)
                    .ward(ward)
                    .streetAddress(street)
                    .latitude(latBd)
                    .longitude(lngBd)
                    .provider("ARCGIS")
                    .build());
        }
        return list;
    }

    private GeocodeLocationResponse reverseWithArcGis(double lat, double lng) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(arcgisBaseUrl + "/reverseGeocode")
                .queryParam("location", lng + "," + lat)
                .queryParam("langCode", "vi")
                .queryParam("f", "pjson")
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return null;
        }

        JsonNode root = objectMapper.readTree(body);
        JsonNode addr = root.path("address");
        if (addr.isMissingNode() || addr.isNull()) {
            return null;
        }

        String fullAddr = firstNonBlank(addr.path("LongLabel").asText(""), addr.path("Match_addr").asText(""));
        String province = normalizeProvinceName(firstNonBlank(addr.path("Region").asText(""), addr.path("City").asText("")));
        String ward = firstNonBlank(addr.path("Neighborhood").asText(""), addr.path("District").asText(""));
        String street = firstNonBlank(addr.path("Address").asText(""), addr.path("ShortLabel").asText(""));

        ParsedAddressParts parsed = parseVietnameseAddress(fullAddr);
        if (province.isBlank()) province = parsed.province();
        if (ward.isBlank()) ward = parsed.ward();
        if (street.isBlank()) street = parsed.streetAddress();

        BigDecimal latBd = BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP);
        BigDecimal lngBd = BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP);

        return GeocodeLocationResponse.builder()
                .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                .formattedAddress(!fullAddr.isBlank() ? fullAddr : String.join(", ", street, ward, province))
                .streetAddress(street)
                .ward(ward)
                .province(province)
                .country("Vietnam")
                .latitude(latBd)
                .longitude(lngBd)
                .provider("ARCGIS")
                .build();
    }

    private List<GeocodeSuggestionResponse> autocompleteWithNominatim(String query, int limit) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(nominatimBaseUrl + "/search")
                .queryParam("q", query)
                .queryParam("format", "jsonv2")
                .queryParam("addressdetails", 1)
                .queryParam("countrycodes", "vn")
                .queryParam("limit", limit)
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        headers.set(HttpHeaders.ACCEPT_LANGUAGE, "vi,en;q=0.8");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return Collections.emptyList();
        }

        JsonNode array = objectMapper.readTree(body);
        if (!array.isArray()) {
            return Collections.emptyList();
        }

        List<GeocodeSuggestionResponse> suggestions = new ArrayList<>();
        for (JsonNode item : array) {
            double itemLat = item.path("lat").asDouble(0.0);
            double itemLon = item.path("lon").asDouble(0.0);
            String displayName = item.path("display_name").asText("");
            String name = item.path("name").asText("");
            JsonNode addr = item.path("address");

            String province = extractNominatimProvince(addr, displayName);
            String ward = extractNominatimWard(addr, displayName);
            String street = extractNominatimStreet(addr, name, displayName);

            BigDecimal latBd = BigDecimal.valueOf(itemLat).setScale(7, RoundingMode.HALF_UP);
            BigDecimal lngBd = BigDecimal.valueOf(itemLon).setScale(7, RoundingMode.HALF_UP);

            String secondary = (!ward.isBlank() && !province.isBlank())
                    ? ward + ", " + province
                    : displayName;

            suggestions.add(GeocodeSuggestionResponse.builder()
                    .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                    .description(displayName)
                    .mainText(!street.isBlank() ? street : displayName.split(",")[0].trim())
                    .secondaryText(secondary)
                    .province(province)
                    .ward(ward)
                    .streetAddress(street)
                    .latitude(latBd)
                    .longitude(lngBd)
                    .provider("OSM")
                    .build());
        }

        return suggestions;
    }

    private GeocodeLocationResponse reverseWithNominatim(double lat, double lng) throws Exception {
        URI uri = UriComponentsBuilder.fromHttpUrl(nominatimBaseUrl + "/reverse")
                .queryParam("lat", lat)
                .queryParam("lon", lng)
                .queryParam("format", "jsonv2")
                .queryParam("addressdetails", 1)
                .encode(StandardCharsets.UTF_8)
                .build()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, "NexusEcommerceAuction/1.0 (contact@nexus.com)");
        headers.set(HttpHeaders.ACCEPT_LANGUAGE, "vi,en;q=0.8");
        ResponseEntity<String> response = restTemplate.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);

        String body = response.getBody();
        if (body == null || body.isBlank()) {
            return null;
        }

        JsonNode root = objectMapper.readTree(body);
        String displayName = root.path("display_name").asText("");
        String name = root.path("name").asText("");
        JsonNode addr = root.path("address");

        String province = extractNominatimProvince(addr, displayName);
        String ward = extractNominatimWard(addr, displayName);
        String street = extractNominatimStreet(addr, name, displayName);

        BigDecimal latBd = BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP);
        BigDecimal lngBd = BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP);

        return GeocodeLocationResponse.builder()
                .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                .formattedAddress(!displayName.isBlank() ? displayName : String.join(", ", street, ward, province))
                .streetAddress(street)
                .ward(ward)
                .province(province)
                .country("Vietnam")
                .latitude(latBd)
                .longitude(lngBd)
                .provider("OSM")
                .build();
    }

    private List<GeocodeSuggestionResponse> autocompleteWithCuratedFallback(String query, int limit) {
        String qLower = query.toLowerCase(Locale.ROOT);
        List<GeocodeSuggestionResponse> matches = new ArrayList<>();

        for (GeocodeLocationResponse loc : CURATED_VN_LOCATIONS) {
            if (loc.formattedAddress().toLowerCase(Locale.ROOT).contains(qLower)
                    || loc.province().toLowerCase(Locale.ROOT).contains(qLower)
                    || loc.ward().toLowerCase(Locale.ROOT).contains(qLower)
                    || loc.streetAddress().toLowerCase(Locale.ROOT).contains(qLower)) {
                matches.add(toSuggestion(loc));
            }
        }

        if (matches.isEmpty()) {
            // Synthesize a suggestion directly from user input + default HCMC/Hanoi so user can always select
            GeocodeLocationResponse base = qLower.contains("hà nội") || qLower.contains("ha noi")
                    ? CURATED_VN_LOCATIONS.get(3)
                    : CURATED_VN_LOCATIONS.get(0);
            matches.add(GeocodeSuggestionResponse.builder()
                    .placeId(base.placeId())
                    .description(query + ", " + base.ward() + ", " + base.province())
                    .mainText(query)
                    .secondaryText(base.ward() + ", " + base.province())
                    .province(base.province())
                    .ward(base.ward())
                    .streetAddress(query)
                    .latitude(base.latitude())
                    .longitude(base.longitude())
                    .provider("OSM")
                    .build());
        }

        return matches.subList(0, Math.min(matches.size(), limit));
    }

    private GeocodeLocationResponse nearestCuratedFallback(double lat, double lng) {
        GeocodeLocationResponse best = CURATED_VN_LOCATIONS.get(0);
        double minDistanceSq = Double.MAX_VALUE;
        for (GeocodeLocationResponse candidate : CURATED_VN_LOCATIONS) {
            double dLat = candidate.latitude().doubleValue() - lat;
            double dLng = candidate.longitude().doubleValue() - lng;
            double distSq = dLat * dLat + dLng * dLng;
            if (distSq < minDistanceSq) {
                minDistanceSq = distSq;
                best = candidate;
            }
        }
        BigDecimal latBd = BigDecimal.valueOf(lat).setScale(7, RoundingMode.HALF_UP);
        BigDecimal lngBd = BigDecimal.valueOf(lng).setScale(7, RoundingMode.HALF_UP);
        return GeocodeLocationResponse.builder()
                .placeId("osm:" + latBd.toPlainString() + "," + lngBd.toPlainString())
                .formattedAddress(best.streetAddress() + ", " + best.ward() + ", " + best.province())
                .streetAddress(best.streetAddress())
                .ward(best.ward())
                .province(best.province())
                .country("Vietnam")
                .latitude(latBd)
                .longitude(lngBd)
                .provider("OSM")
                .build();
    }

    private GeocodeSuggestionResponse toSuggestion(GeocodeLocationResponse loc) {
        return GeocodeSuggestionResponse.builder()
                .placeId(loc.placeId())
                .description(loc.formattedAddress())
                .mainText(loc.streetAddress())
                .secondaryText(loc.ward() + ", " + loc.province())
                .province(loc.province())
                .ward(loc.ward())
                .streetAddress(loc.streetAddress())
                .latitude(loc.latitude())
                .longitude(loc.longitude())
                .provider(loc.provider())
                .build();
    }

    private String extractNominatimProvince(JsonNode addr, String displayName) {
        String raw = firstNonBlank(
                addr.path("city").asText(""),
                addr.path("state").asText(""),
                addr.path("province").asText("")
        );
        if (!raw.isBlank()) {
            return normalizeProvinceName(raw);
        }
        return parseVietnameseAddress(displayName).province();
    }

    private String extractNominatimWard(JsonNode addr, String displayName) {
        String raw = firstNonBlank(
                addr.path("Quarter").asText(""),
                addr.path("quarter").asText(""),
                addr.path("suburb").asText(""),
                addr.path("village").asText(""),
                addr.path("town").asText(""),
                addr.path("city_district").asText(""),
                addr.path("county").asText("")
        );
        if (!raw.isBlank()) {
            return raw;
        }
        return parseVietnameseAddress(displayName).ward();
    }

    private String extractNominatimStreet(JsonNode addr, String name, String displayName) {
        String houseNumber = addr.path("house_number").asText("");
        String road = addr.path("road").asText("");
        if (!houseNumber.isBlank() && !road.isBlank()) {
            return houseNumber + " " + road;
        }
        if (!road.isBlank()) {
            return road;
        }
        if (name != null && !name.isBlank()) {
            return name;
        }
        return parseVietnameseAddress(displayName).streetAddress();
    }

    static String normalizeProvinceName(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String t = raw.trim();
        String lower = t.toLowerCase(Locale.ROOT);
        if (lower.contains("hồ chí minh") || lower.contains("ho chi minh") || lower.equals("tp.hcm") || lower.equals("tphcm")) {
            return "Thành phố Hồ Chí Minh";
        }
        if (lower.contains("hà nội") || lower.contains("ha noi") || lower.equals("hanoi")) {
            return "Thành phố Hà Nội";
        }
        if (lower.contains("đà nẵng") || lower.contains("da nang")) {
            return "Thành phố Đà Nẵng";
        }
        if (lower.contains("hải phòng") || lower.contains("hai phong")) {
            return "Thành phố Hải Phòng";
        }
        if (lower.contains("cần thơ") || lower.contains("can tho")) {
            return "Thành phố Cần Thơ";
        }
        if (lower.contains("huế") || lower.contains("thừa thiên huế")) {
            return "Thành phố Huế";
        }
        return t;
    }

    private record ParsedAddressParts(String streetAddress, String ward, String province) {}

    private ParsedAddressParts parseVietnameseAddress(String fullAddress) {
        if (fullAddress == null || fullAddress.isBlank()) {
            return new ParsedAddressParts("", "", "");
        }
        String[] rawTokens = fullAddress.split(",");
        List<String> tokens = new ArrayList<>();
        for (String token : rawTokens) {
            String trimmed = token.trim();
            if (!trimmed.isBlank()
                    && !trimmed.equalsIgnoreCase("Việt Nam")
                    && !trimmed.equalsIgnoreCase("Vietnam")
                    && !trimmed.matches("^\\d{5,6}$")) {
                tokens.add(trimmed);
            }
        }
        if (tokens.isEmpty()) {
            return new ParsedAddressParts(fullAddress.trim(), "", "");
        }

        String province = normalizeProvinceName(tokens.get(tokens.size() - 1));
        String ward = "";
        for (String token : tokens) {
            String low = token.toLowerCase(Locale.ROOT);
            if (low.startsWith("phường ") || low.startsWith("xã ") || low.startsWith("thị trấn ")) {
                ward = token;
                break;
            }
        }
        if (ward.isBlank() && tokens.size() >= 2) {
            ward = tokens.get(tokens.size() - 2);
        }
        String street = tokens.get(0);
        return new ParsedAddressParts(street, ward, province);
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }

    private <T> T readFromCache(String key, TypeReference<T> typeRef) {
        if (redisTemplate == null) return null;
        try {
            String json = redisTemplate.opsForValue().get(key);
            if (json != null && !json.isBlank()) {
                return objectMapper.readValue(json, typeRef);
            }
        } catch (Exception e) {
            log.debug("Geocoding Redis cache read skipped for key {}: {}", key, e.getMessage());
        }
        return null;
    }

    private void writeToCache(String key, Object value) {
        if (redisTemplate == null || value == null) return;
        try {
            String json = objectMapper.writeValueAsString(value);
            redisTemplate.opsForValue().set(key, json, Duration.ofSeconds(cacheTtlSeconds));
        } catch (Exception e) {
            log.debug("Geocoding Redis cache write skipped for key {}: {}", key, e.getMessage());
        }
    }
}
