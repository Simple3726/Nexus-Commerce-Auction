package com.nexus.user.application.dto;

public record TaxVerificationResult(
        String taxCode,
        String businessName,
        String internationalName,
        String address,
        boolean isValid,
        String statusMessage
) {}

