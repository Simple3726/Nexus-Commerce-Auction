package com.nexus.user.application.service;

import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.application.dto.ManualAddressVerifyRequest;

import java.util.List;
import java.util.UUID;

public interface GeocodingService {

    List<GeocodeSuggestionResponse> autocomplete(String query, Double lat, Double lng, int limit);

    default List<GeocodeSuggestionResponse> autocomplete(
            String query,
            String province,
            String ward,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng,
            int limit
    ) {
        return autocomplete(query, lat, lng, limit);
    }

    default List<GeocodeSuggestionResponse> autocomplete(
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
        return autocomplete(query, province, ward, provinceCode, wardCode, lat, lng, limit);
    }

    GeocodeLocationResponse getPlaceDetail(String placeId, Double lat, Double lng);

    default GeocodeLocationResponse getPlaceDetail(
            String placeId,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(placeId, lat, lng);
    }

    default GeocodeLocationResponse getPlaceDetail(
            UUID actorId,
            String purpose,
            String placeId,
            String provinceCode,
            String wardCode,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(placeId, provinceCode, wardCode, lat, lng);
    }

    default GeocodeLocationResponse getPlaceDetail(
            UUID actorId,
            String purpose,
            String placeId,
            String provinceCode,
            String wardCode,
            String addressDetail,
            Double lat,
            Double lng
    ) {
        return getPlaceDetail(actorId, purpose, placeId, provinceCode, wardCode, lat, lng);
    }

    default GeocodeLocationResponse getPlaceDetail(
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
        return getPlaceDetail(actorId, purpose, placeId, provinceCode, wardCode, addressDetail, lat, lng);
    }

    default GeocodeLocationResponse verifyManualAddress(UUID actorId, ManualAddressVerifyRequest request) {
        throw new UnsupportedOperationException("Manual address verification not supported");
    }

    GeocodeLocationResponse reverseGeocode(double lat, double lng);
}
