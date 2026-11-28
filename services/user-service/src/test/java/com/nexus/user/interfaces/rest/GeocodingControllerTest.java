package com.nexus.user.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.GeocodeSuggestionResponse;
import com.nexus.user.application.service.GeocodingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class GeocodingControllerTest {

    private MockMvc mockMvc;

    @Mock
    private GeocodingService geocodingService;

    @BeforeEach
    void setUp() {
        GeocodingController controller = new GeocodingController(geocodingService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/users/geocoding/autocomplete returns address suggestions")
    void autocomplete_Success() throws Exception {
        GeocodeSuggestionResponse item = GeocodeSuggestionResponse.builder()
                .placeId("vn-hcm-ben-thanh")
                .description("Chợ Bến Thành, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .mainText("Chợ Bến Thành")
                .secondaryText("Phường Bến Thành, Thành phố Hồ Chí Minh")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .latitude(new BigDecimal("10.7725100"))
                .longitude(new BigDecimal("106.6980200"))
                .provider("GOONG")
                .build();

        when(geocodingService.autocomplete("Bến Thành", null, null, 5)).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/users/geocoding/autocomplete").param("q", "Bến Thành"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].placeId").value("vn-hcm-ben-thanh"))
                .andExpect(jsonPath("$.data[0].province").value("Thành phố Hồ Chí Minh"));
    }

    @Test
    @DisplayName("GET /api/v1/users/geocoding/autocomplete rejects invalid short queries with 400")
    void autocomplete_ShortQuery_Returns400() throws Exception {
        mockMvc.perform(get("/api/v1/users/geocoding/autocomplete").param("q", "a"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("GET /api/v1/users/geocoding/reverse returns structured address for coordinates")
    void reverseGeocode_Success() throws Exception {
        GeocodeLocationResponse loc = GeocodeLocationResponse.builder()
                .placeId("vn-hcm-ben-thanh")
                .formattedAddress("Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .streetAddress("Đường Lê Lợi")
                .ward("Phường Bến Thành")
                .province("Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .latitude(new BigDecimal("10.7769000"))
                .longitude(new BigDecimal("106.7009000"))
                .provider("GOONG")
                .build();

        when(geocodingService.reverseGeocode(10.7769, 106.7009)).thenReturn(loc);

        mockMvc.perform(get("/api/v1/users/geocoding/reverse")
                        .param("lat", "10.7769")
                        .param("lng", "106.7009"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.province").value("Thành phố Hồ Chí Minh"))
                .andExpect(jsonPath("$.data.ward").value("Phường Bến Thành"))
                .andExpect(jsonPath("$.data.latitude").value(10.7769));
    }
}

