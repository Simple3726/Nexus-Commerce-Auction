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
public class RespondOfferRequest {

    @NotBlank(message = "action is required (ACCEPT or REJECT)")
    private String action;

    private String note;
}

