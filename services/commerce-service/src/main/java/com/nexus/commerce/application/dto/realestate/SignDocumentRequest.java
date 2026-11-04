package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public class SignDocumentRequest {

    @NotBlank(message = "otpCode is required")
    private String otpCode;

    private String signatureHash;

    private Boolean agreedTerms;
}

