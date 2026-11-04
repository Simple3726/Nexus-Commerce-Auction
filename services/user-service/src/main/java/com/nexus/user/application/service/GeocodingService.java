package com.nexus.user.application.service;

import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;

import java.util.List;

public interface GeocodingService {

    List<GeocodeSuggestionResponse> autocomplete(String query, Double lat, Double lng, int limit);

    GeocodeLocationResponse getPlaceDetail(String placeId, Double lat, Double lng);

    GeocodeLocationResponse reverseGeocode(double lat, double lng);
}

