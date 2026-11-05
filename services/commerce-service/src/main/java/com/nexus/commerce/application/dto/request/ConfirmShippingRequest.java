package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;

@Builder
public record ConfirmShippingRequest(
        @NotBlank(message = "Quote ID is required")
        String quoteId,

        @NotBlank(message = "Carrier code is required")
        String carrierCode,

        @NotBlank(message = "Service type code is required")
        String serviceTypeCode,

        @NotNull(message = "Shipping address is required")
        @Valid
        ShippingAddressDto shippingAddress,

        String couponCode
) {
    public ConfirmShippingRequest(String quoteId, String carrierCode, String serviceTypeCode, ShippingAddressDto shippingAddress) {
        this(quoteId, carrierCode, serviceTypeCode, shippingAddress, null);
    }
}
