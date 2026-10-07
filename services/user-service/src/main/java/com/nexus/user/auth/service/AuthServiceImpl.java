package com.nexus.user.auth.service;

import com.nexus.user.auth.dto.LoginRequest;
import com.nexus.user.auth.dto.RegisterRequest;
import com.nexus.user.auth.dto.RegisterResponse;
import com.nexus.user.auth.dto.TokenResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    @Override
    public RegisterResponse register(RegisterRequest request) {
        // TODO
        return null;
    }

    @Override
    public TokenResponse login(LoginRequest request) {
        // TODO
        return null;
    }

    @Override
    public void logout(String refreshToken) {
        // TODO
    }

    @Override
    public TokenResponse refresh(String refreshToken) {
        // TODO
        return null;
    }
}
