package com.nexus.user.infrastructure.security.oauth2;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.OAuth2UserInfo;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GoogleOAuth2VerifierTest {

    @Mock
    private RestTemplate restTemplate;

    private GoogleOAuth2Verifier verifier;

    @BeforeEach
    void setUp() {
        verifier = new GoogleOAuth2Verifier(restTemplate);
    }

    @Test
    @DisplayName("supports() returns true only for AuthProvider.GOOGLE")
    void supports() {
        assertTrue(verifier.supports(AuthProvider.GOOGLE));
        assertFalse(verifier.supports(null));
    }

    @Test
    @DisplayName("Null or empty token throws BusinessException USR_INVALID_OAUTH2_TOKEN")
    void verify_BlankToken_ThrowsException() {
        BusinessException ex = assertThrows(BusinessException.class, () -> verifier.verify(""));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, ex.getErrorCode());
    }

    @Test
    @DisplayName("Valid Google Tokeninfo -> Returns OAuth2UserInfo")
    @SuppressWarnings("unchecked")
    void verify_ValidToken_ReturnsUserInfo() {
        Map<String, Object> body = new HashMap<>();
        body.put("iss", "https://accounts.google.com");
        body.put("sub", "google-sub-999");
        body.put("email", "test@gmail.com");
        body.put("name", "Google Name");
        body.put("picture", "https://avatar.png");
        body.put("email_verified", "true");

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("valid-token")))
                .thenReturn(response);

        OAuth2UserInfo info = verifier.verify("valid-token");

        assertNotNull(info);
        assertEquals(AuthProvider.GOOGLE, info.provider());
        assertEquals("google-sub-999", info.providerUserId());
        assertEquals("test@gmail.com", info.email());
        assertEquals("Google Name", info.name());
        assertEquals("https://avatar.png", info.avatarUrl());
        assertTrue(info.emailVerified());
    }

    @Test
    @DisplayName("Google Tokeninfo email_verified = false -> Throws USR_OAUTH2_EMAIL_NOT_VERIFIED")
    @SuppressWarnings("unchecked")
    void verify_UnverifiedEmail_ThrowsException() {
        Map<String, Object> body = new HashMap<>();
        body.put("iss", "https://accounts.google.com");
        body.put("sub", "google-sub-999");
        body.put("email", "test@gmail.com");
        body.put("email_verified", false);

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("unverified-token")))
                .thenReturn(response);

        BusinessException ex = assertThrows(BusinessException.class, () -> verifier.verify("unverified-token"));
        assertEquals(UserErrorCode.USR_OAUTH2_EMAIL_NOT_VERIFIED, ex.getErrorCode());
    }

    @Test
    @DisplayName("Google Tokeninfo returns HTTP 400 Bad Request -> Throws USR_INVALID_OAUTH2_TOKEN")
    @SuppressWarnings("unchecked")
    void verify_HttpError_ThrowsException() {
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("bad-token")))
                .thenThrow(new HttpClientErrorException(HttpStatus.BAD_REQUEST));

        BusinessException ex = assertThrows(BusinessException.class, () -> verifier.verify("bad-token"));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, ex.getErrorCode());
    }

    @Test
    @DisplayName("Valid Google OAuth2 Access Token (ya29...) -> Returns OAuth2UserInfo via userinfo endpoint")
    @SuppressWarnings("unchecked")
    void verify_ValidAccessToken_ReturnsUserInfo() {
        Map<String, Object> body = new HashMap<>();
        body.put("sub", "google-sub-access-123");
        body.put("email", "popup_user@gmail.com");
        body.put("name", "Popup User");
        body.put("picture", "https://avatar.png/popup");
        body.put("email_verified", true);

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(eq("https://www.googleapis.com/oauth2/v3/userinfo"), eq(HttpMethod.GET), any(org.springframework.http.HttpEntity.class), any(ParameterizedTypeReference.class)))
                .thenReturn(response);

        OAuth2UserInfo info = verifier.verify("ya29.a0AcM612345");

        assertNotNull(info);
        assertEquals(AuthProvider.GOOGLE, info.provider());
        assertEquals("google-sub-access-123", info.providerUserId());
        assertEquals("popup_user@gmail.com", info.email());
        assertEquals("Popup User", info.name());
        assertEquals("https://avatar.png/popup", info.avatarUrl());
        assertTrue(info.emailVerified());
    }
}
