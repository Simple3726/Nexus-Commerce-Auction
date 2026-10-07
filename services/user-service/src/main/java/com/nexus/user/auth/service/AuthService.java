package com.nexus.user.auth.service;

import com.nexus.user.auth.dto.LoginRequest;
import com.nexus.user.auth.dto.RegisterRequest;
import com.nexus.user.auth.dto.RegisterResponse;
import com.nexus.user.auth.dto.TokenResponse;

public interface AuthService {

    RegisterResponse register(RegisterRequest request);

    TokenResponse login(LoginRequest request);

    void logout(String refreshToken);

    TokenResponse refresh(String refreshToken);
}
