package com.nexus.user.application.service;

import com.nexus.user.application.dto.LoginRequest;
import com.nexus.user.application.dto.RegisterRequest;
import com.nexus.user.application.dto.RegisterResponse;
import com.nexus.user.application.dto.TokenResponse;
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
