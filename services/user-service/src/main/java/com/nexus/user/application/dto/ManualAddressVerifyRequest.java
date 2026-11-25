package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ManualAddressVerifyRequest(
        @JsonProperty("province_code")
        @JsonAlias({"provinceCode", "province_code"})
        @NotBlank(message = "Province code is required")
        @Size(max = 32, message = "Province code must not exceed 32 characters")
        String provinceCode,

        @JsonProperty("ward_code")
        @JsonAlias({"wardCode", "ward_code"})
        @NotBlank(message = "Ward code is required")
        @Size(max = 32, message = "Ward code must not exceed 32 characters")
        String wardCode,

        @JsonProperty("street_address")
        @JsonAlias({"streetAddress", "street_address"})
        @NotBlank(message = "Street address is required")
        @Size(max = 255, message = "Street address must not exceed 255 characters")
        String streetAddress,

        @JsonProperty("address_detail")
        @JsonAlias({"addressDetail", "address_detail"})
        @Size(max = 255, message = "Address detail must not exceed 255 characters")
        String addressDetail,

        @Size(max = 40, message = "Purpose must not exceed 40 characters")
        String purpose
) {
}
