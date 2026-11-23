package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.application.dto.ManualAddressVerifyRequest;
import com.nexus.user.application.service.GeocodingService;
import com.nexus.user.infrastructure.address.AddressSuggestionRateLimiter;
import com.nexus.user.infrastructure.address.AddressVerificationTokenService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users/geocoding")
@Tag(name = "Geocoding & Address Suggestions", description = "Authenticated, rate-limited address autocomplete and place detail proxy")
public class GeocodingController {

    private final GeocodingService geocodingService;
    private final AddressSuggestionRateLimiter rateLimiter;

    @Autowired
    public GeocodingController(GeocodingService geocodingService, AddressSuggestionRateLimiter rateLimiter) {
        this.geocodingService = geocodingService;
        this.rateLimiter = rateLimiter;
    }

    public GeocodingController(GeocodingService geocodingService) {
        this(geocodingService, null);
    }

    @GetMapping("/autocomplete")
    @Operation(summary = "Address autocomplete scoped to selected administrative division")
    public ApiResponse<List<GeocodeSuggestionResponse>> autocomplete(
            Authentication auth,
            HttpServletRequest servletRequest,
            @RequestParam("q") String query,
            @RequestParam(value = "province", required = false) String province,
            @RequestParam(value = "ward", required = false) String ward,
            @RequestParam(value = "provinceCode", required = false) String provinceCode,
            @RequestParam(value = "wardCode", required = false) String wardCode,
            @RequestParam(value = "sessionToken", required = false) String sessionToken,
            @RequestParam(value = "lat", required = false) Double lat,
            @RequestParam(value = "lng", required = false) Double lng,
            @RequestParam(value = "limit", defaultValue = "5") int limit
    ) {
        if (query == null || query.trim().length() < 2 || query.trim().length() > 200) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Query must be between 2 and 200 characters");
        }
        if (limit < 1 || limit > 10) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Limit must be between 1 and 10");
        }
        validateOptionalCoords(lat, lng);
        consumeRateLimit(auth, servletRequest);

        List<GeocodeSuggestionResponse> results =
                (province == null && ward == null && provinceCode == null && wardCode == null && sessionToken == null)
                        ? geocodingService.autocomplete(query, lat, lng, limit)
                        : (sessionToken == null || sessionToken.isBlank()
                                ? geocodingService.autocomplete(query, province, ward, provinceCode, wardCode, lat, lng, limit)
                                : geocodingService.autocomplete(query, province, ward, provinceCode, wardCode, sessionToken, lat, lng, limit));
        return ApiResponse.ok(results, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/place-detail")
    @Operation(summary = "Resolve authoritative place detail, coordinates, and AVT/PCT challenge by placeId")
    public ApiResponse<GeocodeLocationResponse> getPlaceDetail(
            Authentication auth,
            HttpServletRequest servletRequest,
            @RequestParam(value = "placeId", required = false) String placeId,
            @RequestParam(value = "place_id", required = false) String placeIdSnake,
            @RequestParam(value = "provinceCode", required = false) String provinceCode,
            @RequestParam(value = "wardCode", required = false) String wardCode,
            @RequestParam(value = "purpose", required = false) String purpose,
            @RequestParam(value = "addressDetail", required = false) String addressDetail,
            @RequestParam(value = "sessionToken", required = false) String sessionToken,
            @RequestParam(value = "lat", required = false) Double lat,
            @RequestParam(value = "lng", required = false) Double lng
    ) {
        validateOptionalCoords(lat, lng);
        consumeRateLimit(auth, servletRequest);
        String effectivePlaceId = (placeId != null && !placeId.isBlank()) ? placeId : placeIdSnake;
        String normalizedPurpose = AddressVerificationTokenService.normalizePurposeOrDefault(purpose);
        UUID actorId = extractActorId(auth);
        GeocodeLocationResponse detail = (sessionToken == null || sessionToken.isBlank())
                ? geocodingService.getPlaceDetail(
                        actorId, normalizedPurpose, effectivePlaceId, provinceCode, wardCode, addressDetail, lat, lng
                )
                : geocodingService.getPlaceDetail(
                        actorId, normalizedPurpose, effectivePlaceId, provinceCode, wardCode, addressDetail, sessionToken, lat, lng
                );
        return ApiResponse.ok(detail, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/verify-manual")
    @Operation(summary = "Verify manual address via Google Geocoding API and return VERIFIED (AVT) or NEEDS_PIN_CONFIRMATION (PCT)")
    public ApiResponse<GeocodeLocationResponse> verifyManualAddress(
            Authentication auth,
            HttpServletRequest servletRequest,
            @Valid @RequestBody ManualAddressVerifyRequest request
    ) {
        consumeRateLimit(auth, servletRequest);
        UUID actorId = extractActorId(auth);
        GeocodeLocationResponse response = geocodingService.verifyManualAddress(actorId, request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/reverse")
    @Operation(summary = "Coordinate preview helper (always non-authoritative; cannot bypass address verification)")
    public ApiResponse<GeocodeLocationResponse> reverseGeocode(
            Authentication auth,
            HttpServletRequest servletRequest,
            @RequestParam("lat") double lat,
            @RequestParam("lng") double lng
    ) {
        if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
        }
        consumeRateLimit(auth, servletRequest);
        GeocodeLocationResponse location = geocodingService.reverseGeocode(lat, lng);
        return ApiResponse.ok(location, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private void validateOptionalCoords(Double lat, Double lng) {
        if (lat != null && (lat < -90.0 || lat > 90.0)) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
        }
        if (lng != null && (lng < -180.0 || lng > 180.0)) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
        }
    }

    private void consumeRateLimit(Authentication auth, HttpServletRequest req) {
        if (rateLimiter == null) {
            return;
        }
        UUID actorId = extractActorId(auth);
        String key = actorId != null
                ? "user:" + actorId
                : "ip:" + (req != null ? req.getRemoteAddr() : "unknown");
        rateLimiter.checkAndConsume(key);
    }

    private static UUID extractActorId(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return null;
        }
        if (auth.getPrincipal() instanceof Jwt jwt && jwt.getSubject() != null && !jwt.getSubject().isBlank()) {
            return CurrentUser.id(auth);
        }
        String name = auth.getName();
        if (name != null && !name.isBlank()) {
            try {
                return UUID.fromString(name.trim());
            } catch (IllegalArgumentException ignored) {
                return null;
            }
        }
        return null;
    }
}
