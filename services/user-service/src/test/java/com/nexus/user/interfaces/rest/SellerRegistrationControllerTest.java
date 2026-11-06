package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.CheckSlugResponse;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.service.SellerRegistrationService;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SellerRegistrationControllerTest {

    private MockMvc mockMvc;

    @Mock
    private SellerRegistrationService sellerRegistrationService;

    private UUID userId;
    private Authentication auth;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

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

        SellerRegistrationController controller = new SellerRegistrationController(sellerRegistrationService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/seller-registrations: returns 201 when application submitted")
    void submitRegistration_success() throws Exception {
        SubmitSellerRegistrationRequest request = new SubmitSellerRegistrationRequest(
                "Nexus Store",
                "nexus-store",
                "Bio",
                "https://cdn.nexus.com/logo.png",
                "https://cdn.nexus.com/banner.png",
                "contact@store.vn",
                "0909999999",
                "123 Nguyen Trai",
                "Ha Noi",
                null,
                null,
                "Nguyen Van A",
                "001200000001",
                LocalDate.of(2020, 1, 1),
                "CA",
                "https://cdn.nexus.com/front.jpg",
                "https://cdn.nexus.com/back.jpg",
                "https://cdn.nexus.com/selfie.jpg",
                "INDIVIDUAL",
                "0101248141",
                "CONG TY NEXUS",
                "Ha Noi",
                null,
                "VCB",
                "123456789",
                "NGUYEN VAN A",
                true
        );

        SellerRegistrationResponse response = SellerRegistrationResponse.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .storeName("Nexus Store")
                .storeSlug("nexus-store")
                .status("PENDING_APPROVAL")
                .createdAt(Instant.now())
                .build();

        when(sellerRegistrationService.submitRegistration(eq(userId), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/seller-registrations")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.storeName").value("Nexus Store"))
                .andExpect(jsonPath("$.data.status").value("PENDING_APPROVAL"));
    }

    @Test
    @DisplayName("GET /api/v1/seller-registrations/check-slug: returns availability")
    void checkSlug() throws Exception {
        when(sellerRegistrationService.checkSlugAvailability("my-store"))
                .thenReturn(new CheckSlugResponse("my-store", true));

        mockMvc.perform(get("/api/v1/seller-registrations/check-slug")
                        .param("slug", "my-store"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.slug").value("my-store"))
                .andExpect(jsonPath("$.data.available").value(true));
    }
}

