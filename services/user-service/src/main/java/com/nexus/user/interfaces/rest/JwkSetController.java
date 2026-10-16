package com.nexus.user.interfaces.rest;

import com.nimbusds.jose.jwk.JWKSet;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Controller công khai RSA Public Key (JWKS) theo chuẩn RFC 7517 & OIDC.
 *
 * Chức năng:
 * - Expose endpoint: GET /.well-known/jwks.json
 * - Cung cấp Public Key cho các service khác (auction-service, API Gateway...)
 *   để tự giải mã và xác thực chữ ký JWT Token mà không cần gọi network tới user-service.
 * - Sử dụng toPublicJWKSet() để chỉ chia sẻ Public Key, bảo mật tuyệt đối Private Key.
 */
@RestController
@RequiredArgsConstructor
public class JwkSetController {

    private final JWKSet jwkSet;

    @GetMapping("/.well-known/jwks.json")
    public Map<String, Object> getJwkSet() {
        return jwkSet.toPublicJWKSet().toJSONObject();
    }
}
