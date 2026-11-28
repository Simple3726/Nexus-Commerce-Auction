package com.nexus.user.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.UserAddressService;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserJpaRepository;
import com.nexus.user.infrastructure.security.SecurityConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(InternalUserController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "nexus.internal.token=test-internal-secret")
class InternalUserAddressSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private WalletService walletService;

    @MockBean
    private ReputationService reputationService;

    @MockBean
    private UserJpaRepository userJpaRepository;

    @MockBean
    private UserPermissionService userPermissionService;

    @MockBean
    private UserAddressService userAddressService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("GET /api/v1/internal/users/{userId}/addresses/{addressId} returns canonical saved address without fabricating coords")
    void getUserAddress_validTokenAndOwner_returnsAuthoritativeSnapshot() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        UserAddressResponse saved = UserAddressResponse.builder()
                .id(addressId)
                .userId(userId)
                .addressType("SHIPPING")
                .recipientName("Nguyen Van An")
                .phoneNumber("0901234567")
                .streetAddress("12 Nguyen Hue")
                .ward("Phường Sài Gòn")
                .province("Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .fullAddress("12 Nguyen Hue, Phường Sài Gòn, Thành phố Hồ Chí Minh")
                .formattedAddress("12 Nguyen Hue, Phường Sài Gòn, Thành phố Hồ Chí Minh")
                .provinceCode("79")
                .wardCode("26734")
                .ghnProvinceId(202L)
                .ghnWardId(20101L)
                .ghnMappingStatus("MAPPED")
                .adminCatalogVersion("2025-07-v1")
                .verificationStatus("VERIFIED")
                .verificationProvider("VIETMAP")
                .locationPrecision("STREET")
                .spatialVerificationStatus("NOT_CHECKED")
                .verifiedAt(Instant.parse("2026-11-20T10:00:00Z"))
                .latitude(null)
                .longitude(null)
                .isDefault(true)
                .build();

        when(userAddressService.getAddressById(userId, addressId)).thenReturn(saved);

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/{addressId}", userId, addressId)
                        .header("X-Internal-Token", "test-internal-secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.addressId").value(addressId.toString()))
                .andExpect(jsonPath("$.data.userId").value(userId.toString()))
                .andExpect(jsonPath("$.data.streetAddress").value("12 Nguyen Hue"))
                .andExpect(jsonPath("$.data.province").value("Thành phố Hồ Chí Minh"))
                .andExpect(jsonPath("$.data.ward").value("Phường Sài Gòn"))
                .andExpect(jsonPath("$.data.provinceCode").value("79"))
                .andExpect(jsonPath("$.data.wardCode").value("26734"))
                .andExpect(jsonPath("$.data.ghnMappingStatus").value("MAPPED"))
                .andExpect(jsonPath("$.data.adminCatalogVersion").value("2025-07-v1"))
                .andExpect(jsonPath("$.data.verificationStatus").value("VERIFIED"))
                .andExpect(jsonPath("$.data.latitude").doesNotExist())
                .andExpect(jsonPath("$.data.longitude").doesNotExist());
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/{userId}/addresses/{addressId} rejects missing token, bad token, and external buyer JWT with 401")
    void getUserAddress_missingOrInvalidToken_returns401() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-jwt")).thenReturn(Jwt.withTokenValue("buyer-jwt")
                .header("alg", "none")
                .claim("sub", userId.toString())
                .claim("role", List.of("BUYER"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build());

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/{addressId}", userId, addressId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/{addressId}", userId, addressId)
                        .header("X-Internal-Token", "wrong-secret"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/{addressId}", userId, addressId)
                        .header("Authorization", "Bearer buyer-jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        verifyNoInteractions(userAddressService);
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/{userId}/addresses/{addressId} returns 404 for cross-user or missing address")
    void getUserAddress_crossUserOrMissing_returns404() throws Exception {
        UUID attackerId = UUID.randomUUID();
        UUID victimAddressId = UUID.randomUUID();
        when(userAddressService.getAddressById(attackerId, victimAddressId))
                .thenThrow(new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND, "Address not found"));

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/{addressId}", attackerId, victimAddressId)
                        .header("X-Internal-Token", "test-internal-secret"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("USR_ADDRESS_NOT_FOUND"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/users/{userId}/addresses/default returns default shipping address snapshot")
    void getDefaultUserAddress_validToken_returnsDefaultShippingAddress() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        UserAddressResponse defaultShipping = UserAddressResponse.builder()
                .id(addressId)
                .userId(userId)
                .addressType("SHIPPING")
                .recipientName("Thai Tan Phu")
                .phoneNumber("0909123456")
                .streetAddress("45 Le Loi")
                .ward("Phường Bến Nghé")
                .province("Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .fullAddress("45 Le Loi, Phường Bến Nghé, Thành phố Hồ Chí Minh")
                .provinceCode("79")
                .wardCode("26734")
                .ghnProvinceId(202L)
                .ghnWardId(20101L)
                .ghnMappingStatus("MAPPED")
                .verificationStatus("VERIFIED")
                .isDefault(true)
                .build();

        when(userAddressService.getAddresses(userId)).thenReturn(List.of(defaultShipping));
        when(userAddressService.getAddressById(userId, addressId)).thenReturn(defaultShipping);

        mockMvc.perform(get("/api/v1/internal/users/{userId}/addresses/default", userId)
                        .header("X-Internal-Token", "test-internal-secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.addressId").value(addressId.toString()))
                .andExpect(jsonPath("$.data.userId").value(userId.toString()))
                .andExpect(jsonPath("$.data.recipientName").value("Thai Tan Phu"))
                .andExpect(jsonPath("$.data.phoneNumber").value("0909123456"))
                .andExpect(jsonPath("$.data.streetAddress").value("45 Le Loi"))
                .andExpect(jsonPath("$.data.isDefault").value(true));
    }
}
