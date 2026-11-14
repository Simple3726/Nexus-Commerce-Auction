package com.nexus.commerce.infrastructure.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/api/v1/buyer/real-estate/favorites",
                                "/api/v1/buyer/real-estate/favorites/**",
                                "/api/v1/buyer/real-estate/appointments",
                                "/api/v1/buyer/real-estate/appointments/**",
                                "/api/v1/buyer/real-estate/properties/*/available-slots"
                        ).authenticated()
                        .requestMatchers(
                                "/api/v1/admin/promotions",
                                "/api/v1/admin/promotions/**",
                                "/api/v1/admin/orders/analytics",
                                "/api/v1/admin/orders/analytics/**"
                        ).hasRole("ADMIN")
                        .requestMatchers(
                                "/api/v1/seller/promotions",
                                "/api/v1/seller/promotions/**"
                        ).hasRole("SELLER")
                        .requestMatchers(
                                "/actuator/**",
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/api/v1/internal/**",
                                "/api/v1/promotions",
                                "/api/v1/promotions/**",
                                "/api/v1/admin/disputes/**",
                                "/api/v1/admin/orders/**",
                                "/api/v1/seller/orders/**",
                                "/api/v1/buyer/real-estate/**",
                                "/api/v1/products/*/reviews",
                                "/api/v1/products/*/reviews/**",
                                "/api/v1/payments/webhook/**",
                                "/api/v1/payments/vnpay/return",
                                "/api/v1/payments/vnpay/ipn"
                        ).permitAll()
                        .requestMatchers(
                                "/api/v1/cart/**",
                                "/api/v1/checkout/**",
                                "/api/v1/orders/**",
                                "/api/v1/payments/**",
                                "/api/v1/reviews",
                                "/api/v1/reviews/**"
                        ).authenticated()
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())))
                .build();
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter grantedAuthoritiesConverter = new JwtGrantedAuthoritiesConverter();
        grantedAuthoritiesConverter.setAuthoritiesClaimName("role");
        grantedAuthoritiesConverter.setAuthorityPrefix("ROLE_");

        JwtAuthenticationConverter jwtAuthenticationConverter = new JwtAuthenticationConverter();
        jwtAuthenticationConverter.setJwtGrantedAuthoritiesConverter(grantedAuthoritiesConverter);
        return jwtAuthenticationConverter;
    }
}
