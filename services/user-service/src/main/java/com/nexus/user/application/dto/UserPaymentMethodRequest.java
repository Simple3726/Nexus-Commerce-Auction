package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UserPaymentMethodRequest(
        @JsonProperty("payment_type")
        @JsonAlias("paymentType")
        @Size(max = 30, message = "Payment type must not exceed 30 characters")
        String paymentType,

        @JsonProperty("label")
        @Size(max = 60, message = "Label must not exceed 60 characters")
        String label,

        @JsonProperty("bank_code")
        @JsonAlias("bankCode")
        @NotBlank(message = "Bank code is required")
        @Size(max = 30, message = "Bank code must not exceed 30 characters")
        String bankCode,

        @JsonProperty("bank_name")
        @JsonAlias("bankName")
        @NotBlank(message = "Bank name is required")
        @Size(max = 150, message = "Bank name must not exceed 150 characters")
        String bankName,

        @JsonProperty("account_number")
        @JsonAlias("accountNumber")
        @NotBlank(message = "Account number is required")
        @Pattern(regexp = "^[0-9A-Za-z\\s\\-]{4,30}$", message = "Invalid bank account number format")
        String accountNumber,

        @JsonProperty("account_holder_name")
        @JsonAlias("accountHolderName")
        @NotBlank(message = "Account holder name is required")
        @Size(max = 150, message = "Account holder name must not exceed 150 characters")
        String accountHolderName,

        @JsonProperty("branch_name")
        @JsonAlias("branchName")
        @Size(max = 150, message = "Branch name must not exceed 150 characters")
        String branchName,

        @JsonProperty("is_default")
        @JsonAlias("isDefault")
        Boolean isDefault
) {
}

