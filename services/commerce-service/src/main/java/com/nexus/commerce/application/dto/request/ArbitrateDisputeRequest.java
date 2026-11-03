package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ArbitrateDisputeRequest {

    @NotBlank(message = "disputeId is required")
    private String disputeId;

    private String resolutionType;

    private Integer trustPenalty;

    private String adminNotes;

    private String status;

    @JsonSetter("trustPenalty")
    public void setTrustPenaltyRaw(Object val) {
        if (val == null) {
            this.trustPenalty = 0;
            return;
        }
        if (val instanceof Number n) {
            this.trustPenalty = n.intValue();
            return;
        }
        try {
            this.trustPenalty = Integer.parseInt(val.toString().trim());
        } catch (Exception e) {
            this.trustPenalty = 0;
        }
    }
}

