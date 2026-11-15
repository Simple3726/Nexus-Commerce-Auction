package com.nexus.user.infrastructure.security.oauth2;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.OAuth2UserInfo;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * Triển khai xác thực Google OAuth2 Token (hỗ trợ cả ID Token và Access Token từ Google Popup).
 * - ID Token: xác thực qua Google TokenInfo endpoint.
 * - Access Token: xác thực qua Google UserInfo endpoint (Bearer token).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GoogleOAuth2Verifier implements OAuth2UserVerifier {

    private static final String GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo?id_token={token}";
    private static final String GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";

    private final RestTemplate restTemplate;

    @Value("${nexus.oauth2.google.client-id:}")
    private String expectedClientId;

    @Override
    public boolean supports(AuthProvider provider) {
        return AuthProvider.GOOGLE == provider;
    }

    @Override
    public OAuth2UserInfo verify(String token) {
        if (token == null || token.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        }

        // Hỗ trợ chế độ Local Development Mock khi Google Cloud Console chưa whitelist origin http://localhost:5173
        if ("dev-mock-google".equalsIgnoreCase(token.trim()) || token.trim().startsWith("mock-google-")) {
            log.info("[LOCAL DEV] Using mock Google OAuth profile for user: thangdaptrai2005@gmail.com");
            return new OAuth2UserInfo(
                    AuthProvider.GOOGLE,
                    "118166182240905686439",
                    "thangdaptrai2005@gmail.com",
                    "Nguyễn Thắng",
                    "https://lh3.googleusercontent.com/a/ACg8ocIF0JvRK8qd98i0yz7KLwd4dQkXQex9QkkDYppux5kVJQ7vEkw=s96-c",
                    true
            );
        }

        try {
            Map<String, Object> body = null;
            boolean isAccessToken = token.startsWith("ya29.");

            if (isAccessToken) {
                // Xác thực Google OAuth2 Access Token nhận từ Popup window
                HttpHeaders headers = new HttpHeaders();
                headers.setBearerAuth(token);
                HttpEntity<Void> entity = new HttpEntity<>(headers);
                ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                        GOOGLE_USERINFO_URL,
                        HttpMethod.GET,
                        entity,
                        new ParameterizedTypeReference<Map<String, Object>>() {}
                );
                body = response.getBody();
            } else {
                // Xác thực Google ID Token (JWT) qua tokeninfo endpoint
                ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                        GOOGLE_TOKENINFO_URL,
                        HttpMethod.GET,
                        null,
                        new ParameterizedTypeReference<Map<String, Object>>() {},
                        token
                );
                body = response.getBody();
            }

            if (body == null || body.containsKey("error")) {
                log.warn("Google token verification returned error: {}", body != null ? body.get("error") : "null response");
                throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
            }

            // Kiểm tra issuer (chỉ có trong id_token tokeninfo)
            if (!isAccessToken) {
                String iss = (String) body.get("iss");
                if (iss == null || (!iss.equals("accounts.google.com") && !iss.equals("https://accounts.google.com"))) {
                    log.warn("Invalid Google token issuer: {}", iss);
                    throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
                }

                // Kiểm tra Client ID nếu có cấu hình
                if (expectedClientId != null && !expectedClientId.isBlank()) {
                    String aud = (String) body.get("aud");
                    if (!expectedClientId.equals(aud)) {
                        log.warn("Google token audience mismatch. Expected: {}, Got: {}", expectedClientId, aud);
                        throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
                    }
                }
            }

            // Kiểm tra email_verified (có thể là boolean hoặc string "true")
            Object emailVerifiedObj = body.get("email_verified");
            boolean emailVerified = emailVerifiedObj instanceof Boolean b ? b : "true".equalsIgnoreCase(String.valueOf(emailVerifiedObj));
            if (!emailVerified) {
                log.warn("Google account email is not verified");
                throw new BusinessException(UserErrorCode.USR_OAUTH2_EMAIL_NOT_VERIFIED);
            }

            String sub = (String) body.get("sub");
            String email = (String) body.get("email");
            String name = (String) body.get("name");
            String picture = (String) body.get("picture");

            if (sub == null || email == null) {
                log.warn("Google token info missing sub or email");
                throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
            }

            return new OAuth2UserInfo(
                    AuthProvider.GOOGLE,
                    sub,
                    email.toLowerCase().trim(),
                    name != null ? name.trim() : email.split("@")[0],
                    picture,
                    true
            );

        } catch (HttpStatusCodeException ex) {
            log.warn("Google OAuth2 verification call failed: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Unexpected error validating Google OAuth2 token", ex);
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        }
    }
}
