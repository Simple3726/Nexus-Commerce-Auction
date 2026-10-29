package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Authentication APIs (SRS 3.1.1, UC-US-01..02, UC-US-12..15)")
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    @Operation(summary = "Register new account (Step 1: Send OTP)", description = "Validate registration info, cache pending registration in Redis, and send 6-digit OTP verification code to email")
    public ApiResponse<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        RegisterResponse response = authService.register(request);
        return ApiResponse.ok("Verification OTP code has been sent to your email. Please verify within 10 minutes.", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/register/verify")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Verify registration OTP (Step 2: Complete Registration)", description = "Verify 6-digit OTP code from email, officially persist user into database, and send welcome email")
    public ApiResponse<RegisterResponse> verifyRegistration(@Valid @RequestBody VerifyRegistrationRequest request) {
        RegisterResponse response = authService.verifyRegistration(request);
        return ApiResponse.ok("Registration verified and account created successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/register/resend-otp")
    @Operation(summary = "Resend registration OTP", description = "Resend a new 6-digit OTP verification code for a pending registration (60s cooldown)")
    public ApiResponse<Void> resendRegistrationOtp(@Valid @RequestBody ResendRegistrationOtpRequest request) {
        authService.resendRegistrationOtp(request);
        return ApiResponse.okMsg("A new 6-digit verification code has been sent to your email", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/login")
    @Operation(summary = "Login", description = "Authenticate using email or phone and password to receive JWT tokens")
    public ApiResponse<TokenResponse> login(@Valid @RequestBody LoginRequest request) {
        TokenResponse response = authService.login(request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/logout")
    @Operation(summary = "Logout", description = "Revoke refresh token and terminate session")
    public ApiResponse<Void> logout(@RequestHeader("X-Refresh-Token") String refreshToken) {
        authService.logout(refreshToken);
        return ApiResponse.ok(null, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Refresh token", description = "Obtain a new pair of access and refresh tokens using a valid refresh token")
    public ApiResponse<TokenResponse> refresh(@RequestHeader("X-Refresh-Token") String refreshToken) {
        TokenResponse response = authService.refresh(refreshToken);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Forgot password", description = "Send 6-digit verification code to user email for password reset")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
        return ApiResponse.okMsg("Password reset code has been sent if the email exists", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Reset password", description = "Reset user password using 6-digit OTP received via email")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ApiResponse.okMsg("Password has been reset successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/social-login")
    @Operation(summary = "Social login", description = "Authenticate with third-party identity providers (Google, Facebook, etc...)")
    public ApiResponse<TokenResponse> socialLogin(@Valid @RequestBody SocialLoginRequest request) {
        TokenResponse response = authService.socialLogin(request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
