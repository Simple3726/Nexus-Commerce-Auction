package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

import java.math.BigDecimal;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GeocodeSuggestionResponse(
        @JsonProperty("place_id") String placeId,
        String description,
        @JsonProperty("main_text") String mainText,
        @JsonProperty("secondary_text") String secondaryText,
        String province,
        String ward,
        @JsonProperty("street_address") String streetAddress,
        @JsonProperty("province_code") String provinceCode,
        @JsonProperty("ward_code") String wardCode,
        BigDecimal latitude,
        BigDecimal longitude,
        String precision,
        Boolean authoritative,
        String provider
) {
    @JsonProperty("provinceCode")
    public String getProvinceCodeCamel() {
        return provinceCode;
    }

    @JsonProperty("wardCode")
    public String getWardCodeCamel() {
        return wardCode;
    }
    @JsonProperty("placeId")
    public String getPlaceIdCamel() {
        return placeId;
    }

    @JsonProperty("mainText")
    public String getMainTextCamel() {
        return mainText;
    }

    @JsonProperty("secondaryText")
    public String getSecondaryTextCamel() {
        return secondaryText;
    }

    @JsonProperty("streetAddress")
    public String getStreetAddressCamel() {
        return streetAddress;
    }
}

