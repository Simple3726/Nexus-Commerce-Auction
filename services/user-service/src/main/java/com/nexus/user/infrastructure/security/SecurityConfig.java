package com.nexus.user.infrastructure.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Cấu hình Spring Security cho user-service.
 *
 * Trách nhiệm:
 *  1. Khai báo BCryptPasswordEncoder   → hash mật khẩu khi register, verify khi login.
 *  2. Sinh RSA KeyPair tự động          → dùng Private Key để ký JWT (RS256).
 *  3. Expose JWKSource (Public Key)     → các service khác (auction-service...) fetch về
 *                                         qua GET /.well-known/jwks.json để xác thực chữ ký token.
 *  4. Khai báo JwtEncoder               → NimbusJwtEncoder dùng để tạo Access Token (RS256).
 *  5. Khai báo JwtDecoder               → NimbusJwtDecoder dùng để decode/validate JWT trên
 *                                         các endpoint protected của chính user-service
 *                                         (vd: GET /api/v1/users/me).
 *  6. SecurityFilterChain               → định nghĩa endpoint nào public, endpoint nào cần JWT.
 */
@Configuration
@EnableWebSecurity
@org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity
public class SecurityConfig {

    // ─────────────────────────────────────────────────────────────────────
    // 1. PasswordEncoder
    // ─────────────────────────────────────────────────────────────────────
    /**
     * BCryptPasswordEncoder với strength mặc định (10 rounds).
     * Dùng trong AuthServiceImpl.register() để hash password,
     * và trong AuthServiceImpl.login() để kiểm tra password nhập vào.
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    // ─────────────────────────────────────────────────────────────────────
    // 2. RSA KeyPair – sinh tự động mỗi lần khởi động
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Sinh RSA KeyPair 2048-bit tự động khi Spring Boot khởi động.
     *
     * LƯU Ý QUAN TRỌNG:
     *   - Development: Sinh mới mỗi lần restart → HOÀN TOÀN ổn vì đây là dev.
     *   - Production : Phải load từ file PEM hoặc Secret Manager (Vault/AWS Secrets)
     *     để tránh mất hết token sau mỗi lần deploy lại service.
     *   - Trong tương lai: externalize ra application.yml với
     *     nexus.jwt.private-key và nexus.jwt.public-key.
     */
    @Bean
    public KeyPair rsaKeyPair() {
        try {
            java.io.File keyFile = new java.io.File(System.getProperty("java.io.tmpdir"), "nexus-dev-rsa.key");
            if (keyFile.exists()) {
                try (java.io.ObjectInputStream ois = new java.io.ObjectInputStream(new java.io.FileInputStream(keyFile))) {
                    return (KeyPair) ois.readObject();
                } catch (Exception ex) {
                    // fall through and regenerate
                }
            }
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);         // 2048-bit là minimum an toàn
            KeyPair pair = generator.generateKeyPair();
            try (java.io.ObjectOutputStream oos = new java.io.ObjectOutputStream(new java.io.FileOutputStream(keyFile))) {
                oos.writeObject(pair);
            } catch (Exception ignored) {}
            return pair;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate RSA KeyPair", e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // 3. JWKSet & JWKSource – Quản lý RSA KeySet để ký JWT và Expose Public Key
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Bean JWKSet chứa cặp khóa RSA (kid, Public Key, Private Key).
     * Được inject vào:
     *   1. JwkSetController: công khai Public Key qua GET /.well-known/jwks.json.
     *   2. jwkSource bean: cung cấp Private Key để ký Access Token.
     */
    @Bean
    public JWKSet jwkSet(KeyPair rsaKeyPair) {
        RSAPublicKey  publicKey  = (RSAPublicKey)  rsaKeyPair.getPublic();
        RSAPrivateKey privateKey = (RSAPrivateKey) rsaKeyPair.getPrivate();
        RSAKey rsaKey = new RSAKey.Builder(publicKey)
                .privateKey(privateKey)
                .keyID(UUID.randomUUID().toString())   // key ID dùng cho JWT header "kid"
                .build();
        return new JWKSet(rsaKey);
    }

    /**
     * JWKSource bọc JWKSet dưới dạng bất biến,
     * được NimbusJwtEncoder sử dụng để ký Access Token (RS256).
     */
    @Bean
    public JWKSource<SecurityContext> jwkSource(JWKSet jwkSet) {
        return new ImmutableJWKSet<>(jwkSet);
    }

    // ─────────────────────────────────────────────────────────────────────
    // 4. JwtEncoder – dùng để TẠO (ký) Access Token
    // ─────────────────────────────────────────────────────────────────────
    /**
     * NimbusJwtEncoder dùng RSA Private Key để ký JWT bằng thuật toán RS256.
     * Được inject vào JwtIssuerImpl để tạo access token sau khi user login/register.
     */
    @Bean
    public JwtEncoder jwtEncoder(JWKSource<SecurityContext> jwkSource) {
        return new NimbusJwtEncoder(jwkSource);
    }

    // ─────────────────────────────────────────────────────────────────────
    // 5. JwtDecoder – dùng để ĐỌC (xác thực) JWT trên các endpoint protected
    // ─────────────────────────────────────────────────────────────────────
    /**
     * NimbusJwtDecoder dùng RSA Public Key để verify chữ ký JWT.
     * Được SecurityFilterChain dùng khi client gọi GET /api/v1/users/me
     * với Bearer Token trong header Authorization.
     */
    @Bean
    public JwtDecoder jwtDecoder(KeyPair rsaKeyPair) {
        return NimbusJwtDecoder
                .withPublicKey((RSAPublicKey) rsaKeyPair.getPublic())
                .build();
    }

    // ─────────────────────────────────────────────────────────────────────
    // 6. SecurityFilterChain – quy tắc bảo mật cho từng endpoint
    // ─────────────────────────────────────────────────────────────────────
    /**
     * Định nghĩa SecurityFilterChain cho user-service:
     *
     *  ✅ PUBLIC  (không cần token):
     *     - /api/v1/auth/**           → register, login, logout, refresh
     *     - /.well-known/jwks.json    → cung cấp Public Key cho các service khác
     *     - /v3/api-docs/**           → SpringDoc OpenAPI spec
     *     - /swagger-ui/**            → Swagger UI
     *     - /actuator/**              → health check, prometheus metrics
     *
     *  🔒 PROTECTED (cần JWT Bearer token):
     *     - /api/v1/users/**          → GET /me, PUT /me (profile)
     *     - Mọi endpoint khác
     *
     *  Cấu hình chung (stateless REST API):
     *     - Tắt CSRF                  → không cần cho REST API (no browser session)
     *     - Tắt HTTP Basic            → dùng JWT thay thế
     *     - Session STATELESS         → không dùng server-side session
     *     - JWT Resource Server       → Spring tự xác thực Bearer token qua JwtDecoder
     */
    @Bean
    @Order(1)
    public SecurityFilterChain internalUserFilterChain(
            HttpSecurity http,
            ObjectMapper objectMapper,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            Environment environment
    ) throws Exception {
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, internalToken);
        return http
                .securityMatcher("/api/v1/internal/**")
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(
                        new InternalTokenAuthenticationFilter(internalToken, objectMapper),
                        UsernamePasswordAuthenticationFilter.class
                )
                .authorizeHttpRequests(auth -> auth.anyRequest().hasRole("INTERNAL"))
                .build();
    }

    @Bean
    @Order(2)
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            // Kích hoạt CORS với cấu hình nguồn gốc phía dưới
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))

            // Tắt CSRF – REST API stateless không cần
            .csrf(AbstractHttpConfigurer::disable)

            // Tắt HTTP Basic authentication – dùng JWT
            .httpBasic(AbstractHttpConfigurer::disable)

            // Không dùng session phía server
            .sessionManagement(session ->
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

            // Quy tắc phân quyền theo endpoint
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    "/api/v1/auth/**",          // Tất cả auth endpoints
                    "/api/v1/users/*/reputation", // Public reputation overview (SRS 3.1.2.6)
                    "/api/v1/users/*/public-profile", // Public user profile overview
                    "/api/v1/users/*/store",          // Public seller store info
                    "/api/v1/users/addresses/admin-divisions/**", // Unified 2-level administrative catalog (read-only)
                    "/api/v1/wallets/vnpay-ipn",  // VNPay Webhook IPN
                    "/api/v1/wallets/top-up/vnpay-return", // VNPay Return URL redirect
                    "/api/v1/seller-registrations/check-slug", // Check slug availability
                    "/.well-known/jwks.json",   // JWK Set cho các service khác
                    "/v3/api-docs/**",          // OpenAPI spec
                    "/swagger-ui/**",           // Swagger UI
                    "/swagger-ui.html",
                    "/actuator/**",             // Health & metrics
                    "/error"                    // Cho phép Spring Boot chuyển tiếp trang lỗi trả về đúng status
                ).permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/admin/tickets").authenticated()
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated()   // Các endpoint còn lại cần JWT
            )

            // Kích hoạt JWT Resource Server – ánh xạ claim "role" sang ROLE_ADMIN / ROLE_SELLER / ROLE_BUYER
            .oauth2ResourceServer(oauth2 ->
                oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())));

        return http.build();
    }

    /**
     * Chuyển đổi claim "role" trong JWT (BUYER, SELLER, ADMIN) thành Spring Security GrantedAuthority
     * dạng ROLE_ADMIN, ROLE_SELLER, ROLE_BUYER cho hasRole() / @PreAuthorize.
     */
    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter grantedAuthoritiesConverter = new JwtGrantedAuthoritiesConverter();
        grantedAuthoritiesConverter.setAuthoritiesClaimName("role");
        grantedAuthoritiesConverter.setAuthorityPrefix("ROLE_");

        JwtAuthenticationConverter jwtAuthenticationConverter = new JwtAuthenticationConverter();
        jwtAuthenticationConverter.setJwtGrantedAuthoritiesConverter(grantedAuthoritiesConverter);
        return jwtAuthenticationConverter;
    }

    /**
     * Cấu hình CORS cho phép các ứng dụng Frontend kết nối mượt mà tới user-service.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of("*"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setExposedHeaders(List.of("Authorization", "X-Refresh-Token", "X-Trace-Id"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public RestTemplate restTemplate() {
        org.springframework.http.client.SimpleClientHttpRequestFactory factory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        return new RestTemplate(factory);
    }
}

