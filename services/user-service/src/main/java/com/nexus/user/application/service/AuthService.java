package com.nexus.user.application.service;

import com.nexus.user.application.dto.LoginRequest;
import com.nexus.user.application.dto.RegisterRequest;
import com.nexus.user.application.dto.RegisterResponse;
import com.nexus.user.application.dto.TokenResponse;

public interface AuthService {

    RegisterResponse register(RegisterRequest request);

    TokenResponse login(LoginRequest request);

    void logout(String refreshToken);

    TokenResponse refresh(String refreshToken);
}
