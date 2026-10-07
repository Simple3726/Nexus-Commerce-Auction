package com.nexus.user.infrastructure.security;

import com.nexus.user.application.dto.TokenResponse;
import com.nexus.user.application.port.JwtIssuer;
import com.nexus.user.domain.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class JwtIssuerImpl implements JwtIssuer {

    @Override
    public TokenResponse issue(User user) {
        // TODO
        return null;
    }

    @Override
    public TokenResponse refresh(String refreshToken) {
        // TODO
        return null;
    }

    @Override
    public void revoke(String refreshToken) {
        // TODO
    }
}
