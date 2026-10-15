package com.nexus.user.application.port;

import com.nexus.user.application.dto.OAuth2UserInfo;
import com.nexus.user.domain.model.AuthProvider;

/**
 * Strategy interface xác thực token từ các nhà cung cấp OAuth2 bên thứ 3.
 * Mỗi nhà cung cấp (Google, Facebook, GitHub,...) sẽ có một class triển khai tương ứng.
 */
public interface OAuth2UserVerifier {

    boolean supports(AuthProvider provider);

    OAuth2UserInfo verify(String token);
}
