package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;

public interface AuthService {

    RegisterResponse register(RegisterRequest request);

    RegisterResponse verifyRegistration(VerifyRegistrationRequest request);

    void resendRegistrationOtp(ResendRegistrationOtpRequest request);

    TokenResponse login(LoginRequest request);

    void logout(String refreshToken);

    TokenResponse refresh(String refreshToken);

    void forgotPassword(ForgotPasswordRequest request);

    void resetPassword(ResetPasswordRequest request);

    TokenResponse socialLogin(SocialLoginRequest request);
}
