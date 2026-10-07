package com.nexus.user.common.security;

import com.nexus.user.auth.dto.TokenResponse;
import com.nexus.user.user.entity.User;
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
