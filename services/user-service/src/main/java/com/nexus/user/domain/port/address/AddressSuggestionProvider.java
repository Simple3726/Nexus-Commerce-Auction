package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.AddressSuggestion;
import com.nexus.user.domain.model.address.AddressSuggestionQuery;
import com.nexus.user.domain.model.address.PlaceDetailResult;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface AddressSuggestionProvider {

    String providerName();

    boolean isAuthoritative();

    boolean isAvailable();

    List<AddressSuggestion> suggest(AddressSuggestionQuery query);

    Optional<PlaceDetailResult> getPlaceDetail(String placeId, String expectedProvinceCode, String expectedWardCode);

    default Optional<PlaceDetailResult> getPlaceDetail(
            String placeId,
            String expectedProvinceCode,
            String expectedWardCode,
            String sessionToken
    ) {
        return getPlaceDetail(placeId, expectedProvinceCode, expectedWardCode);
    }

    default Optional<PlaceDetailResult> geocodeManualAddress(
            String streetAddress,
            String wardName,
            String provinceName,
            String expectedProvinceCode,
            String expectedWardCode
    ) {
        return Optional.empty();
    }

    default Optional<PlaceDetailResult> reverseGeocodeCoordinates(BigDecimal latitude, BigDecimal longitude) {
        return Optional.empty();
    }
}
