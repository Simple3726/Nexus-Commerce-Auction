package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record UserPaymentMethodResponse(
        UUID id,
        UUID userId,
        String paymentType,
        String label,
        String bankCode,
        String bankName,
        String accountNumber,
        String maskedAccountNumber,
        String accountHolderName,
        String branchName,
        String vietQrUrl,
        boolean isDefault,
        boolean isVerified,
        Instant createdAt,
        Instant updatedAt
) {
    @JsonProperty("paymentType")
    public String getPaymentTypeCamel() {
        return paymentType;
    }

    @JsonProperty("bankCode")
    public String getBankCodeCamel() {
        return bankCode;
    }

    @JsonProperty("bankName")
    public String getBankNameCamel() {
        return bankName;
    }

    @JsonProperty("accountNumber")
    public String getAccountNumberCamel() {
        return accountNumber;
    }

    @JsonProperty("maskedAccountNumber")
    public String getMaskedAccountNumberCamel() {
        return maskedAccountNumber;
    }

    @JsonProperty("accountHolderName")
    public String getAccountHolderNameCamel() {
        return accountHolderName;
    }

    @JsonProperty("branchName")
    public String getBranchNameCamel() {
        return branchName;
    }

    @JsonProperty("vietQrUrl")
    public String getVietQrUrlCamel() {
        return vietQrUrl;
    }

    @JsonProperty("isDefault")
    public boolean getIsDefaultCamel() {
        return isDefault;
    }

    @JsonProperty("isVerified")
    public boolean getIsVerifiedCamel() {
        return isVerified;
    }
}

