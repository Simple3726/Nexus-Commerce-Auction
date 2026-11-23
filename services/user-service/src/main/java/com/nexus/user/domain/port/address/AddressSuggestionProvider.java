package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.AddressSuggestion;
import com.nexus.user.domain.model.address.AddressSuggestionQuery;
import com.nexus.user.domain.model.address.PlaceDetailResult;

import java.util.List;
import java.util.Optional;

public interface AddressSuggestionProvider {

    String providerName();

    boolean isAuthoritative();

    boolean isAvailable();

    List<AddressSuggestion> suggest(AddressSuggestionQuery query);

    Optional<PlaceDetailResult> getPlaceDetail(String placeId, String expectedProvinceCode, String expectedWardCode);
}
