package com.nexus.user.infrastructure.security.oauth2;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.port.OAuth2UserVerifier;
import com.nexus.user.domain.model.AuthProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OAuth2VerifierFactoryTest {

    @Test
    @DisplayName("Find verifier supporting provider")
    void getVerifier_SupportedProvider_ReturnsVerifier() {
        OAuth2UserVerifier googleVerifier = mock(OAuth2UserVerifier.class);
        when(googleVerifier.supports(AuthProvider.GOOGLE)).thenReturn(true);

        OAuth2VerifierFactory factory = new OAuth2VerifierFactory(List.of(googleVerifier));

        OAuth2UserVerifier result = factory.getVerifier(AuthProvider.GOOGLE);
        assertEquals(googleVerifier, result);
    }

    @Test
    @DisplayName("Unsupported provider throws BusinessException USR_UNSUPPORTED_OAUTH2_PROVIDER")
    void getVerifier_UnsupportedProvider_ThrowsException() {
        OAuth2VerifierFactory factory = new OAuth2VerifierFactory(List.of());

        BusinessException ex = assertThrows(BusinessException.class, () -> factory.getVerifier(AuthProvider.GOOGLE));
        assertEquals(UserErrorCode.USR_UNSUPPORTED_OAUTH2_PROVIDER, ex.getErrorCode());
    }

    @Test
    @DisplayName("Null provider throws BusinessException USR_UNSUPPORTED_OAUTH2_PROVIDER")
    void getVerifier_NullProvider_ThrowsException() {
        OAuth2VerifierFactory factory = new OAuth2VerifierFactory(List.of());

        BusinessException ex = assertThrows(BusinessException.class, () -> factory.getVerifier(null));
        assertEquals(UserErrorCode.USR_UNSUPPORTED_OAUTH2_PROVIDER, ex.getErrorCode());
    }
}
