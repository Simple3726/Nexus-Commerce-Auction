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
class FacebookOAuth2VerifierTest {

    @Mock
    private RestTemplate restTemplate;

    private FacebookOAuth2Verifier verifier;

    @BeforeEach
    void setUp() {
        verifier = new FacebookOAuth2Verifier(restTemplate);
    }

    @Test
    @DisplayName("supports() chỉ trả về true cho AuthProvider.FACEBOOK")
    void supports() {
        assertTrue(verifier.supports(AuthProvider.FACEBOOK));
        assertFalse(verifier.supports(AuthProvider.GOOGLE));
        assertFalse(verifier.supports(null));
    }

    @Test
    @DisplayName("Token null hoặc rỗng ném BusinessException USR_INVALID_OAUTH2_TOKEN")
    void verify_BlankToken_ThrowsException() {
        BusinessException exBlank = assertThrows(BusinessException.class, () -> verifier.verify("   "));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, exBlank.getErrorCode());

        BusinessException exNull = assertThrows(BusinessException.class, () -> verifier.verify(null));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, exNull.getErrorCode());
    }

    @Test
    @DisplayName("Facebook Graph API hợp lệ có email -> Trả về OAuth2UserInfo")
    @SuppressWarnings("unchecked")
    void verify_ValidToken_ReturnsUserInfo() {
        Map<String, Object> body = new HashMap<>();
        body.put("id", "facebook-id-1660038452178129");
        body.put("name", "Nguyen Van A");
        body.put("email", "nguyenvana@example.com");

        Map<String, Object> pictureData = new HashMap<>();
        pictureData.put("url", "https://platform-lookaside.fbsbx.com/avatar.jpg");
        Map<String, Object> picture = new HashMap<>();
        picture.put("data", pictureData);
        body.put("picture", picture);

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("valid-fb-token")))
                .thenReturn(response);

        OAuth2UserInfo info = verifier.verify("valid-fb-token");

        assertNotNull(info);
        assertEquals(AuthProvider.FACEBOOK, info.provider());
        assertEquals("facebook-id-1660038452178129", info.providerUserId());
        assertEquals("nguyenvana@example.com", info.email());
        assertEquals("Nguyen Van A", info.name());
        assertEquals("https://platform-lookaside.fbsbx.com/avatar.jpg", info.avatarUrl());
        assertTrue(info.emailVerified());
    }

    @Test
    @DisplayName("Facebook Graph API không có email -> Tạo placeholder email và emailVerified=false")
    @SuppressWarnings("unchecked")
    void verify_MissingEmail_ReturnsPlaceholderEmail() {
        Map<String, Object> body = new HashMap<>();
        body.put("id", "facebook-id-1660038452178129");
        body.put("name", "Nguyen Van A");
        // Không có field email (đăng ký bằng số điện thoại hoặc từ chối cấp quyền email)

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("no-email-token")))
                .thenReturn(response);

        OAuth2UserInfo info = verifier.verify("no-email-token");

        assertNotNull(info);
        assertEquals(AuthProvider.FACEBOOK, info.provider());
        assertEquals("facebook-id-1660038452178129", info.providerUserId());
        assertEquals("facebook-id-1660038452178129" + FacebookOAuth2Verifier.FB_PLACEHOLDER_DOMAIN, info.email());
        assertEquals("Nguyen Van A", info.name());
        assertFalse(info.emailVerified());
    }

    @Test
    @DisplayName("Facebook Graph API trả về error object -> Ném USR_INVALID_OAUTH2_TOKEN")
    @SuppressWarnings("unchecked")
    void verify_FacebookErrorBody_ThrowsException() {
        Map<String, Object> body = new HashMap<>();
        body.put("error", Map.of("message", "Malformed access token"));

        ResponseEntity<Map<String, Object>> response = ResponseEntity.ok(body);
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("error-token")))
                .thenReturn(response);

        BusinessException ex = assertThrows(BusinessException.class, () -> verifier.verify("error-token"));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, ex.getErrorCode());
    }

    @Test
    @DisplayName("Facebook Graph API trả về HTTP 400 Bad Request -> Ném USR_INVALID_OAUTH2_TOKEN")
    @SuppressWarnings("unchecked")
    void verify_HttpError_ThrowsException() {
        when(restTemplate.exchange(anyString(), eq(HttpMethod.GET), isNull(), any(ParameterizedTypeReference.class), eq("bad-fb-token")))
                .thenThrow(new HttpClientErrorException(HttpStatus.BAD_REQUEST));

        BusinessException ex = assertThrows(BusinessException.class, () -> verifier.verify("bad-fb-token"));
        assertEquals(UserErrorCode.USR_INVALID_OAUTH2_TOKEN, ex.getErrorCode());
    }
}
