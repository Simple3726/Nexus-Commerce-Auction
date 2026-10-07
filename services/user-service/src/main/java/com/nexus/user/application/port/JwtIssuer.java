package com.nexus.user.application.port;

import com.nexus.user.application.dto.TokenResponse;
import com.nexus.user.domain.model.User;

/**
 * Port cho JWT issuer – application layer gọi, infrastructure implement bằng Nimbus/Spring.
 */
public interface JwtIssuer {

    TokenResponse issue(User user);

    TokenResponse refresh(String refreshToken);

    void revoke(String refreshToken);
}
