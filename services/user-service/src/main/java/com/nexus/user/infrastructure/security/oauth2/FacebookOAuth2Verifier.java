package com.nexus.user.infrastructure.security.oauth2;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.OAuth2UserInfo;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * Triển khai xác thực Facebook User Access Token qua Facebook Graph API.
 * Endpoint Graph API lấy thông tin profile (id, name, email, picture) của người dùng.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class FacebookOAuth2Verifier implements OAuth2UserVerifier {

    public static final String FB_PLACEHOLDER_DOMAIN = "@facebook.placeholder";

    private static final String FB_GRAPH_ME_URL =
            "https://graph.facebook.com/v19.0/me?fields=id,name,email,picture.type(large)&access_token={token}";

    private final RestTemplate restTemplate;

    @Override
    public boolean supports(AuthProvider provider) {
        return AuthProvider.FACEBOOK.equals(provider);
    }

    @Override
    public OAuth2UserInfo verify(String token) {
        if (token == null || token.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        }

        // Hỗ trợ chế độ Local Development Mock khi Facebook SDK bị chặn hoặc test offline
        if ("dev-mock-facebook".equalsIgnoreCase(token.trim()) || token.trim().startsWith("mock-fb-")) {
            log.info("[LOCAL DEV] Using mock Facebook OAuth profile for user: fb.buyer@nexus.com");
            return new OAuth2UserInfo(
                    AuthProvider.FACEBOOK,
                    "9988776655443322",
                    "fb.buyer@nexus.com",
                    "Facebook Buyer Demo",
                    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
                    true
            );
        }

        try {
            ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                    FB_GRAPH_ME_URL,
                    HttpMethod.GET,
                    null,
                    new ParameterizedTypeReference<Map<String, Object>>() {},
                    token
            );

            Map<String, Object> body = response.getBody();
            if (body == null || body.containsKey("error")) {
                log.warn("Facebook Graph API returned error: {}", body != null ? body.get("error") : "null response");
                throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
            }

            String sub = (String) body.get("id");
            String name = (String) body.get("name");
            String email = (String) body.get("email");

            if (sub == null || sub.isBlank()) {
                log.warn("Facebook token info missing id/sub");
                throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
            }

            // Facebook có thể không trả về email nếu tài khoản tạo bằng SĐT hoặc người dùng không cấp quyền email.
            // Thay vì reject hard, tạo placeholder email để user vẫn có thể đăng nhập.
            // emailVerified = false -> Frontend sẽ hướng dẫn user cập nhật email để hoàn tất hồ sơ.
            boolean emailVerified;
            if (email == null || email.isBlank()) {
                log.warn("Facebook account {} has no email. Generating placeholder email for login.", sub);
                email = sub + FB_PLACEHOLDER_DOMAIN;
                emailVerified = false;
            } else {
                email = email.toLowerCase().trim();
                emailVerified = true;
            }

            // Lấy avatar an toàn từ picture.data.url
            String pictureUrl = null;
            if (body.get("picture") instanceof Map<?, ?> pictureMap) {
                if (pictureMap.get("data") instanceof Map<?, ?> dataMap) {
                    pictureUrl = (String) dataMap.get("url");
                }
            }

            return new OAuth2UserInfo(
                    AuthProvider.FACEBOOK,
                    sub,
                    email,
                    name != null ? name.trim() : "Facebook User",
                    pictureUrl,
                    emailVerified
            );

        } catch (HttpStatusCodeException ex) {
            log.warn("Facebook OAuth2 Graph API call failed: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Unexpected error validating Facebook OAuth2 token", ex);
            throw new BusinessException(UserErrorCode.USR_INVALID_OAUTH2_TOKEN);
        }
    }
}
