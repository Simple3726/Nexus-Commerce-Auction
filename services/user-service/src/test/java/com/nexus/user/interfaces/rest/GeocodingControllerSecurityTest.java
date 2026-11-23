package com.nexus.user.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.address.FakeDeterministicAddressSuggestionProvider;
import com.nexus.user.application.service.GeocodingService;
import com.nexus.user.application.service.GeocodingServiceImpl;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(GeocodingController.class)
@Import({
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        GeocodingControllerSecurityTest.TestBeans.class
})
@org.springframework.test.context.TestPropertySource(properties = {
        "nexus.address.verification.hmac-secret=" + GeocodingControllerSecurityTest.TEST_SECRET,
        "nexus.address.verification.evidence-ttl-seconds=600",
        "nexus.address.verification.allowed-clock-skew-seconds=30",
        "nexus.address.verification.suggestion-rate-limit-per-minute=100",
        "nexus.address.verification.require-verification-token=false"
})
class GeocodingControllerSecurityTest {

    static final String TEST_SECRET = "test-only-mvc-security-hmac-secret-0123456789abcdef";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AddressVerificationTokenService tokenService;

    @Autowired
    private VersionedAdministrativeDivisionCatalog catalog;

    @Autowired
    private AddressVerificationProperties properties;

    @Autowired
    private StringRedisTemplate redisTemplate;

    @MockBean
    private JwtDecoder jwtDecoder;

    @TestConfiguration
    static class TestBeans {
        @Bean
        AddressVerificationProperties addressVerificationProperties() {
            AddressVerificationProperties props = new AddressVerificationProperties();
            props.setHmacSecret(TEST_SECRET);
            props.setEvidenceTtlSeconds(600L);
            props.setAllowedClockSkewSeconds(30L);
            props.setSuggestionRateLimitPerMinute(100);
            props.setRequireVerificationToken(false);
            return props;
        }

        @Bean
        VersionedAdministrativeDivisionCatalog divisionCatalog() {
            return new VersionedAdministrativeDivisionCatalog();
        }

        @Bean
        AddressVerificationTokenService addressVerificationTokenService(AddressVerificationProperties props) {
            return new AddressVerificationTokenService(props);
        }

        @Bean
        @SuppressWarnings("unchecked")
        StringRedisTemplate mockRedisTemplate() {
            StringRedisTemplate redis = mock(StringRedisTemplate.class);
            ValueOperations<String, String> valueOps = mock(ValueOperations.class);
            when(redis.opsForValue()).thenReturn(valueOps);
            return redis;
        }

        @Bean
        AddressSuggestionRateLimiter addressSuggestionRateLimiter(
                AddressVerificationProperties props,
                StringRedisTemplate redis
        ) {
            return new AddressSuggestionRateLimiter(props, redis);
        }

        @Bean
        GeocodingService geocodingService(
                VersionedAdministrativeDivisionCatalog catalog,
                AddressVerificationProperties props,
                StringRedisTemplate redis,
                AddressVerificationTokenService tokenService
        ) {
            return new GeocodingServiceImpl(
                    new FakeDeterministicAddressSuggestionProvider(),
                    catalog,
                    props,
                    redis,
                    tokenService
            );
        }
    }

    private Jwt jwtFor(UUID userId) {
        return new Jwt(
                "jwt-" + userId,
                Instant.now().minusSeconds(30),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "RS256"),
                Map.of("sub", userId.toString(), "role", "BUYER")
        );
    }

    @Test
    void geocodingEndpoints_rejectUnauthenticatedRequestsWith401() throws Exception {
        mockMvc.perform(get("/api/v1/users/geocoding/autocomplete").param("q", "Bến Thành"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/users/geocoding/place-detail").param("placeId", "fake-hcm-ben-thanh-123"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/users/geocoding/reverse").param("lat", "10.77").param("lng", "106.70"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @SuppressWarnings("unchecked")
    void placeDetail_bindsTokenStrictlyToAuthenticatedJwtActor_andIsolatesSharedRedisCache() throws Exception {
        UUID realUser = UUID.randomUUID();
        UUID secondUser = UUID.randomUUID();
        UUID spoofedQueryUser = UUID.randomUUID();

        when(jwtDecoder.decode("token-user-a")).thenReturn(jwtFor(realUser));
        when(jwtDecoder.decode("token-user-b")).thenReturn(jwtFor(secondUser));

        AtomicReference<String> cachedJson = new AtomicReference<>();
        ValueOperations<String, String> valueOps = redisTemplate.opsForValue();
        doAnswer(inv -> {
            String key = inv.getArgument(0);
            if (key.startsWith("addr:detail:")) {
                return cachedJson.get();
            }
            return null;
        }).when(valueOps).get(anyString());
        doAnswer(inv -> {
            String key = inv.getArgument(0);
            String val = inv.getArgument(1);
            if (key.startsWith("addr:detail:")) {
                cachedJson.set(val);
            }
            return null;
        }).when(valueOps).set(anyString(), anyString(), any());

        // Even if client tries passing ?userId=spoofedQueryUser, actor must come strictly from authenticated JWT sub!
        String respA = mockMvc.perform(get("/api/v1/users/geocoding/place-detail")
                        .header("Authorization", "Bearer token-user-a")
                        .param("placeId", "fake-hcm-ben-thanh-123")
                        .param("userId", spoofedQueryUser.toString())
                        .param("purpose", "STORE_REGISTRATION"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verificationToken").isNotEmpty())
                .andExpect(jsonPath("$.data.hasStreetNumber").value(true))
                .andReturn().getResponse().getContentAsString();

        // Shared Redis entry must NEVER contain verificationToken
        assertNotNull(cachedJson.get());
        assertFalse(cachedJson.get().contains("verificationToken"));
        assertFalse(cachedJson.get().contains("verification_token"));

        // Second user hitting the SAME cached place-detail gets a Redis cache HIT and a distinct token bound to secondUser
        String respB = mockMvc.perform(get("/api/v1/users/geocoding/place-detail")
                        .header("Authorization", "Bearer token-user-b")
                        .param("placeId", "fake-hcm-ben-thanh-123")
                        .param("purpose", "STORE_REGISTRATION"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verificationToken").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        assertNotEquals(respA, respB);
        verify(valueOps, times(1)).set(org.mockito.ArgumentMatchers.argThat(k -> k.startsWith("addr:detail:")), anyString(), any());

        // Disallowed purpose is rejected with 400
        mockMvc.perform(get("/api/v1/users/geocoding/place-detail")
                        .header("Authorization", "Bearer token-user-a")
                        .param("placeId", "fake-hcm-ben-thanh-123")
                        .param("purpose", "INVALID_ADMIN_BYPASS"))
                .andExpect(status().isBadRequest());

        // Missing HMAC secret when requireVerificationToken=true fails closed without exposing secret in error body
        String originalSecret = properties.getHmacSecret();
        boolean originalRequire = properties.isRequireVerificationToken();
        try {
            properties.setHmacSecret("");
            properties.setRequireVerificationToken(true);
            mockMvc.perform(get("/api/v1/users/geocoding/place-detail")
                            .header("Authorization", "Bearer token-user-a")
                            .param("placeId", "fake-hcm-ben-thanh-123"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(content().string(not(containsString(originalSecret))));
        } finally {
            properties.setHmacSecret(originalSecret);
            properties.setRequireVerificationToken(originalRequire);
        }
    }
}
