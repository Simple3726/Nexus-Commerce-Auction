package com.nexus.user.auth.controller;

import com.nexus.common.api.ApiResponse;
import com.nexus.user.auth.dto.LoginRequest;
import com.nexus.user.auth.dto.RegisterRequest;
import com.nexus.user.auth.dto.RegisterResponse;
import com.nexus.user.auth.dto.TokenResponse;
import com.nexus.user.auth.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        // TODO
        return null;
    }

    @PostMapping("/login")
    public ApiResponse<TokenResponse> login(@Valid @RequestBody LoginRequest request) {
        // TODO
        return null;
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(@RequestHeader("X-Refresh-Token") String refreshToken) {
        // TODO
        return null;
    }

    @PostMapping("/refresh")
    public ApiResponse<TokenResponse> refresh(@RequestHeader("X-Refresh-Token") String refreshToken) {
        // TODO
        return null;
    }
}
