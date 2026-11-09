package com.nexus.auction.infrastructure.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Security filter chain ưu tiên (@Order(1)) cho các internal endpoints (/api/v1/internal/**).
 * Xác thực bằng X-Internal-Token ở tầng Controller, không yêu cầu Bearer JWT người dùng.
 */
@Configuration
public class InternalEndpointSecurityConfig {

    @Bean
    @Order(1)
    SecurityFilterChain internalApiFilterChain(HttpSecurity http) throws Exception {
        return http
                .securityMatcher("/api/v1/internal/**")
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .build();
    }
}
