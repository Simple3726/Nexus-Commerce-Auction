package com.nexus.user.common.security;

import com.nexus.user.auth.dto.TokenResponse;
import com.nexus.user.user.entity.User;

public interface JwtIssuer {

    TokenResponse issue(User user);

    TokenResponse refresh(String refreshToken);

    void revoke(String refreshToken);
}
