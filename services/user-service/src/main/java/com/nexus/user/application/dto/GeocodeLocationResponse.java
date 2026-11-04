package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

import java.math.BigDecimal;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GeocodeLocationResponse(
        @JsonProperty("place_id") String placeId,
        @JsonProperty("formatted_address") String formattedAddress,
        @JsonProperty("street_address") String streetAddress,
        String ward,
        String province,
        String country,
        BigDecimal latitude,
        BigDecimal longitude,
        String provider
) {
    @JsonProperty("placeId")
    public String getPlaceIdCamel() {
        return placeId;
    }

    @JsonProperty("formattedAddress")
    public String getFormattedAddressCamel() {
        return formattedAddress;
    }

    @JsonProperty("streetAddress")
    public String getStreetAddressCamel() {
        return streetAddress;
    }
}

