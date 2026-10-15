package com.nexus.user.infrastructure.security.oauth2;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Factory điều phối và cung cấp đúng OAuth2UserVerifier theo AuthProvider (Strategy Pattern).
 * Khi bổ sung nhà cung cấp mới (Facebook, GitHub), chỉ cần implement OAuth2UserVerifier,
 * Spring sẽ tự động inject vào danh sách verifiers mà không cần sửa code hiện tại.
 */
@Component
@RequiredArgsConstructor
public class OAuth2VerifierFactory {

    private final List<OAuth2UserVerifier> verifiers;

    public OAuth2UserVerifier getVerifier(AuthProvider provider) {
        if (provider == null) {
            throw new BusinessException(UserErrorCode.USR_UNSUPPORTED_OAUTH2_PROVIDER);
        }
        return verifiers.stream()
                .filter(v -> v.supports(provider))
                .findFirst()
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_UNSUPPORTED_OAUTH2_PROVIDER));
    }
}
