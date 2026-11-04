package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.application.service.GeocodingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/users/geocoding")
@RequiredArgsConstructor
@Tag(name = "Geocoding & Map Proxy", description = "Address Autocomplete, Place Detail, and Reverse Geocoding APIs (Goong Maps + OpenStreetMap Fallback)")
public class GeocodingController {

    private final GeocodingService geocodingService;

    @GetMapping("/autocomplete")
    @Operation(summary = "Address autocomplete", description = "Suggest Vietnam addresses as the user types, using Goong Autocomplete API with OpenStreetMap fallback")
    public ApiResponse<List<GeocodeSuggestionResponse>> autocomplete(
            @RequestParam("q") String query,
            @RequestParam(value = "lat", required = false) Double lat,
            @RequestParam(value = "lng", required = false) Double lng,
            @RequestParam(value = "limit", defaultValue = "5") int limit) {
        List<GeocodeSuggestionResponse> results = geocodingService.autocomplete(query, lat, lng, limit);
        return ApiResponse.ok(results, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/place-detail")
    @Operation(summary = "Get place detail & GPS coordinates", description = "Resolve Place ID to exact latitude, longitude, and administrative components (Province, Ward, Street)")
    public ApiResponse<GeocodeLocationResponse> getPlaceDetail(
            @RequestParam(value = "placeId", required = false) String placeId,
            @RequestParam(value = "place_id", required = false) String placeIdSnake,
            @RequestParam(value = "lat", required = false) Double lat,
            @RequestParam(value = "lng", required = false) Double lng) {
        String effectivePlaceId = (placeId != null && !placeId.isBlank()) ? placeId : placeIdSnake;
        GeocodeLocationResponse detail = geocodingService.getPlaceDetail(effectivePlaceId, lat, lng);
        return ApiResponse.ok(detail, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/reverse")
    @Operation(summary = "Reverse geocoding (GPS to Address)", description = "Resolve GPS coordinates (latitude, longitude) from map click or marker drag into structured Vietnam address")
    public ApiResponse<GeocodeLocationResponse> reverseGeocode(
            @RequestParam("lat") double lat,
            @RequestParam("lng") double lng) {
        GeocodeLocationResponse location = geocodingService.reverseGeocode(lat, lng);
        return ApiResponse.ok(location, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

