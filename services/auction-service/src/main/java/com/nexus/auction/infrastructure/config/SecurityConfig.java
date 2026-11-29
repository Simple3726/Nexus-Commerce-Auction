package com.nexus.auction.infrastructure.config;

import java.util.ArrayList;
import java.util.Collection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

/** Stateless JWT resource server (SRS 5.4). JWT do User Service phát hành, Gateway đã xác thực sơ bộ. */
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(
                                "/actuator/health/**",
                                "/actuator/prometheus",
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/ws/auctions/**"
                        ).permitAll()
                        .requestMatchers("/api/v1/admin/auctions/**").hasRole("ADMIN")
                        .requestMatchers("/api/v1/seller/**").hasAnyRole("SELLER", "ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/auctions/*/inquiries/*/answer").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/auctions/*/bids").hasAnyRole("BUYER", "SELLER")
                        .requestMatchers(HttpMethod.GET, "/api/v1/users/me/bids").hasAnyRole("BUYER", "SELLER")
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/auctions",
                                "/api/v1/auctions/*",
                                "/api/v1/auctions/by-slug/*",
                                "/api/v1/auctions/*/bids",
                                "/api/v1/auctions/*/settlement",
                                "/api/v1/auctions/*/inquiries"
                        ).permitAll()
                        .requestMatchers("/api/v1/auctions/**").authenticated()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(o -> o.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())))
                .build();
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter defaultConverter = new JwtGrantedAuthoritiesConverter();

        JwtAuthenticationConverter jwtAuthenticationConverter = new JwtAuthenticationConverter();
        jwtAuthenticationConverter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>(defaultConverter.convert(jwt));

            // Trích xuất claim "role" (ví dụ: "SELLER", "ADMIN", "BUYER")
            String singleRole = jwt.getClaimAsString("role");
            if (singleRole != null && !singleRole.isBlank()) {
                String normalized = singleRole.trim().toUpperCase();
                authorities.add(new SimpleGrantedAuthority(normalized.startsWith("ROLE_") ? normalized : "ROLE_" + normalized));
            }

            // Trích xuất claim "roles" nếu là mảng
            Object rolesClaim = jwt.getClaims().get("roles");
            if (rolesClaim instanceof Collection<?> roles) {
                for (Object r : roles) {
                    if (r != null) {
                        String rStr = r.toString().trim().toUpperCase();
                        authorities.add(new SimpleGrantedAuthority(rStr.startsWith("ROLE_") ? rStr : "ROLE_" + rStr));
                    }
                }
            }

            return authorities;
        });

        return jwtAuthenticationConverter;
    }
}
