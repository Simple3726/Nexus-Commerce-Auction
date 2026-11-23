package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonIgnoreProperties(ignoreUnknown = true)
public record GeocodeLocationResponse(
        @JsonProperty("place_id") String placeId,
        @JsonProperty("formatted_address") String formattedAddress,
        @JsonProperty("street_address") String streetAddress,
        String ward,
        String province,
        @JsonProperty("province_code") String provinceCode,
        @JsonProperty("ward_code") String wardCode,
        String country,
        BigDecimal latitude,
        BigDecimal longitude,
        String precision,
        Boolean authoritative,
        String provider,
        @JsonProperty("has_street_number") Boolean hasStreetNumber,
        @JsonProperty("premise_type") String premiseType,
        @JsonProperty("verification_token") String verificationToken,
        @JsonProperty("evidence_expires_at") Instant evidenceExpiresAt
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

    @JsonProperty("formattedAddress")
    public String getFormattedAddressCamel() {
        return formattedAddress;
    }

    @JsonProperty("streetAddress")
    public String getStreetAddressCamel() {
        return streetAddress;
    }

    @JsonProperty("hasStreetNumber")
    public Boolean getHasStreetNumberCamel() {
        return hasStreetNumber;
    }

    @JsonProperty("premiseType")
    public String getPremiseTypeCamel() {
        return premiseType;
    }

    @JsonProperty("verificationToken")
    public String getVerificationTokenCamel() {
        return verificationToken;
    }

    @JsonProperty("evidenceExpiresAt")
    public Instant getEvidenceExpiresAtCamel() {
        return evidenceExpiresAt;
    }
}

