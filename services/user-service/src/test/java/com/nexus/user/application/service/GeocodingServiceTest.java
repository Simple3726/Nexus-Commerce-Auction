package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GeocodingServiceTest {

    @Mock
    private RestTemplate restTemplate;

    private GeocodingServiceImpl geocodingService;

    @BeforeEach
    void setUp() {
        geocodingService = new GeocodingServiceImpl(restTemplate, null);
    }

    @Test
    @DisplayName("Autocomplete falls back gracefully to curated Vietnam locations when external network is unavailable")
    void autocomplete_FallbackWhenOffline() {
        when(restTemplate.exchange(any(), any(), any(), eq(String.class)))
                .thenThrow(new RestClientException("Network unreachable"));

        List<GeocodeSuggestionResponse> suggestions = geocodingService.autocomplete("Bến Thành", null, null, 5);

        assertFalse(suggestions.isEmpty());
        assertEquals("Thành phố Hồ Chí Minh", suggestions.get(0).province());
        assertNotNull(suggestions.get(0).latitude());
        assertNotNull(suggestions.get(0).longitude());
    }

    @Test
    @DisplayName("Reverse geocode resolves GPS coordinates to nearest Vietnam address when offline")
    void reverseGeocode_FallbackWhenOffline() {
        when(restTemplate.exchange(any(), any(), any(), eq(String.class)))
                .thenThrow(new RestClientException("Network unreachable"));

        GeocodeLocationResponse location = geocodingService.reverseGeocode(10.7769, 106.7009);

        assertNotNull(location);
        assertEquals("Thành phố Hồ Chí Minh", location.province());
        assertEquals(10.7769, location.latitude().doubleValue(), 0.0001);
        assertEquals(106.7009, location.longitude().doubleValue(), 0.0001);
    }

    @Test
    @DisplayName("Reverse geocode rejects out-of-range GPS coordinates")
    void reverseGeocode_InvalidCoordinates_ThrowsException() {
        assertThrows(BusinessException.class, () -> geocodingService.reverseGeocode(95.0, 106.7));
        assertThrows(BusinessException.class, () -> geocodingService.reverseGeocode(10.7, 195.0));
    }
}

