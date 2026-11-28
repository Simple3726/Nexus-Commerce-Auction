package com.nexus.catalog.infrastructure.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/actuator/**",
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/api/v1/internal/catalog/**"
                        ).permitAll()
                        // BE2-04: Explicit authenticated matchers placed BEFORE public GET /api/v1/products/**
                        .requestMatchers(HttpMethod.POST, "/api/v1/products/*/apply").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/v1/products/*/concierge-requests").authenticated()
                        .requestMatchers("/api/v1/job-applications/**").authenticated()
                        .requestMatchers("/api/v1/concierge-requests/**").authenticated()
                        .requestMatchers("/api/v1/seller/products/*/job-applications").authenticated()
                        .requestMatchers("/api/v1/seller/job-applications/**").authenticated()
                        .requestMatchers("/api/v1/seller/products/*/concierge-requests").authenticated()
                        .requestMatchers("/api/v1/seller/concierge-requests/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/products", "/api/v1/products/**", "/api/v1/search", "/api/v1/search/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/search/ai/**").permitAll()
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/search/ai/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/categories", "/api/v1/categories/**").permitAll()
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))
                .build();
    }
}
