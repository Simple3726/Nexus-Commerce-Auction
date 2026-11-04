package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.service.UserAddressService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserAddressControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @Mock
    private UserAddressService userAddressService;

    private UUID userId;
    private Authentication auth;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        Jwt jwt = Jwt.withTokenValue("mock-access-token")
                .header("alg", "none")
                .claim("sub", userId.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        auth = new JwtAuthenticationToken(jwt);

        UserAddressController controller = new UserAddressController(userAddressService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/users/addresses returns user's saved addresses with GPS coordinates")
    void getAddresses_Success() throws Exception {
        UUID addrId = UUID.randomUUID();
        UserAddressResponse addr = UserAddressResponse.builder()
                .id(addrId)
                .userId(userId)
                .label("Home")
                .recipientName("Nguyen Van A")
                .phoneNumber("0987654321")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .streetAddress("123 Lê Lợi")
                .fullAddress("123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .latitude(new BigDecimal("10.7769000"))
                .longitude(new BigDecimal("106.7009000"))
                .isDefault(true)
                .build();

        when(userAddressService.getAddresses(userId)).thenReturn(List.of(addr));

        mockMvc.perform(get("/api/v1/users/addresses").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].label").value("Home"))
                .andExpect(jsonPath("$.data[0].province").value("Thành phố Hồ Chí Minh"))
                .andExpect(jsonPath("$.data[0].latitude").value(10.7769))
                .andExpect(jsonPath("$.data[0].longitude").value(106.7009));
    }

    @Test
    @DisplayName("POST /api/v1/users/addresses accepts camelCase frontend payload and returns 201 Created")
    void createAddress_AcceptsCamelCasePayload() throws Exception {
        UUID addrId = UUID.randomUUID();
        UserAddressResponse saved = UserAddressResponse.builder()
                .id(addrId)
                .userId(userId)
                .label("Home (HCMC)")
                .recipientName("Nguyen Van A")
                .phoneNumber("0987654321")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .streetAddress("123 Lê Lợi")
                .fullAddress("123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .latitude(new BigDecimal("10.7769000"))
                .longitude(new BigDecimal("106.7009000"))
                .isDefault(true)
                .build();

        when(userAddressService.createAddress(eq(userId), any(UserAddressRequest.class))).thenReturn(saved);

        String payload = """
                {
                    "label": "Home (HCMC)",
                    "recipientName": "Nguyen Van A",
                    "phone": "0987654321",
                    "city": "Thành phố Hồ Chí Minh",
                    "ward": "Phường Bến Thành",
                    "addressLine": "123 Lê Lợi",
                    "country": "Vietnam",
                    "latitude": 10.7769,
                    "longitude": 106.7009,
                    "isDefault": true
                }
                """;

        mockMvc.perform(post("/api/v1/users/addresses")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(addrId.toString()))
                .andExpect(jsonPath("$.data.recipientName").value("Nguyen Van A"))
                .andExpect(jsonPath("$.data.city").value("Thành phố Hồ Chí Minh"));
    }

    @Test
    @DisplayName("PUT /api/v1/users/addresses/{id}/default sets default address")
    void setDefaultAddress_Success() throws Exception {
        UUID addrId = UUID.randomUUID();
        UserAddressResponse updated = UserAddressResponse.builder()
                .id(addrId)
                .userId(userId)
                .isDefault(true)
                .build();

        when(userAddressService.setDefaultAddress(userId, addrId)).thenReturn(updated);

        mockMvc.perform(put("/api/v1/users/addresses/{id}/default", addrId).principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isDefault").value(true));
    }

    @Test
    @DisplayName("DELETE /api/v1/users/addresses/{id} deletes address")
    void deleteAddress_Success() throws Exception {
        UUID addrId = UUID.randomUUID();
        doNothing().when(userAddressService).deleteAddress(userId, addrId);

        mockMvc.perform(delete("/api/v1/users/addresses/{id}", addrId).principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}

