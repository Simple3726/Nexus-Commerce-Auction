package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AvailableSlotsResponse {

    private String propertyId;
    private String date;
    private List<SlotAvailabilityDto> slots;

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SlotAvailabilityDto {
        private String timeSlot;

        @JsonProperty("isAvailable")
        private boolean isAvailable;
    }
}
