package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

import java.util.UUID;

@Builder
public record ConfirmShippingRequest(
        @NotBlank(message = "Quote ID is required")
        String quoteId,

        @NotBlank(message = "Carrier code is required")
        String carrierCode,

        @NotBlank(message = "Service type code is required")
        String serviceTypeCode,

        @Valid
        ShippingAddressDto shippingAddress,

        String couponCode,
        UUID shippingAddressId
) {
    public ConfirmShippingRequest(String quoteId, String carrierCode, String serviceTypeCode, ShippingAddressDto shippingAddress) {
        this(quoteId, carrierCode, serviceTypeCode, shippingAddress, null, null);
    }

    public ConfirmShippingRequest(
            String quoteId,
            String carrierCode,
            String serviceTypeCode,
            ShippingAddressDto shippingAddress,
            String couponCode
    ) {
        this(quoteId, carrierCode, serviceTypeCode, shippingAddress, couponCode, null);
    }
}
