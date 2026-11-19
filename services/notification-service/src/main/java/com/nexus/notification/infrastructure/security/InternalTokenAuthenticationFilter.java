package com.nexus.notification.infrastructure.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.List;

/**
 * Security filter enforcing constant-time X-Internal-Token verification for /api/v1/internal/**
 * without relying on permitAll() or accepting client JWTs as internal credentials.
 */
public class InternalTokenAuthenticationFilter extends OncePerRequestFilter {

    public static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_LOCAL_TOKEN = "nexus-internal-secret-token";

    private final String expectedInternalToken;
    private final ObjectMapper objectMapper;

    public InternalTokenAuthenticationFilter(String expectedInternalToken, ObjectMapper objectMapper) {
        this.expectedInternalToken = expectedInternalToken;
        this.objectMapper = objectMapper;
    }

    public static void validateProdConfiguration(Environment environment, String configuredToken) {
        if (environment == null || environment.getActiveProfiles() == null) {
            return;
        }
        boolean restrictedProfile = Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "prod".equalsIgnoreCase(p)
                        || "production".equalsIgnoreCase(p)
                        || "staging".equalsIgnoreCase(p));
        if (restrictedProfile && (configuredToken == null
                || configuredToken.isBlank()
                || DEFAULT_LOCAL_TOKEN.equals(configuredToken.trim()))) {
            throw new IllegalStateException(
                    "Production/Staging requires non-default nexus.internal.token for notification internal APIs"
            );
        }
    }

    public static boolean isTokenValid(String providedToken, String expectedToken) {
        if (providedToken == null || providedToken.isBlank()
                || expectedToken == null || expectedToken.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                providedToken.trim().getBytes(StandardCharsets.UTF_8),
                expectedToken.trim().getBytes(StandardCharsets.UTF_8)
        );
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String providedToken = request.getHeader(INTERNAL_TOKEN_HEADER);
        if (!isTokenValid(providedToken, expectedInternalToken)) {
            SecurityContextHolder.clearContext();
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            ApiResponse<Void> body = ApiResponse.fail(
                    "NOTIF_INVALID_INTERNAL_TOKEN",
                    "Invalid or missing internal authentication token",
                    null,
                    MDC.get(TraceIdFilter.MDC_KEY)
            );
            objectMapper.writeValue(response.getWriter(), body);
            return;
        }

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "internal-service",
                null,
                List.of(new SimpleGrantedAuthority("ROLE_INTERNAL"))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
        filterChain.doFilter(request, response);
    }
}
