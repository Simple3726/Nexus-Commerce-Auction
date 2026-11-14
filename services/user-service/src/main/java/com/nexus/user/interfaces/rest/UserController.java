package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.ChangePasswordRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.PublicUserProfileResponse;
import com.nexus.user.application.dto.UpdateProfileRequest;
import com.nexus.user.application.dto.UserProfileResponse;
import com.nexus.user.application.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@Tag(name = "User Profile", description = "User Profile Management APIs (SRS 3.1.1, UC-US-03, UC-US-06..07)")
public class UserController {

    private final UserService userService;

    @GetMapping("/{id}/public-profile")
    @Operation(summary = "Get public user profile", description = "Retrieve public profile information of a user or seller by ID")
    public ApiResponse<PublicUserProfileResponse> getPublicProfile(@PathVariable UUID id) {
        PublicUserProfileResponse response = userService.getPublicProfile(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/store")
    @Operation(summary = "Get seller store info", description = "Retrieve store profile, rating, and seller details by seller ID")
    public ApiResponse<com.nexus.user.application.dto.SellerStoreResponse> getSellerStore(@PathVariable UUID id) {
        com.nexus.user.application.dto.SellerStoreResponse response = userService.getSellerStore(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping({"/profile", "/me"})
    @Operation(summary = "View user profile", description = "Retrieve profile information of the currently authenticated user")
    public ApiResponse<UserProfileResponse> getProfile(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        UserProfileResponse response = userService.getProfile(userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping({"/profile", "/me"})
    @Operation(summary = "Update user profile", description = "Update basic profile information: full_name, gender, address, dob")
    public ApiResponse<IdResponse> updateProfile(Authentication auth,
                                                 @Valid @RequestBody UpdateProfileRequest request) {
        UUID userId = CurrentUser.id(auth);
        IdResponse response = userService.updateProfile(userId, request);
        return ApiResponse.ok("Profile updated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change password", description = "Change password for the currently authenticated user account (PROFILE.CHANGE_PASSWORD)")
    public ApiResponse<Void> changePassword(Authentication auth,
                                            @Valid @RequestBody ChangePasswordRequest request) {
        UUID userId = CurrentUser.id(auth);
        userService.changePassword(userId, request);
        return ApiResponse.okMsg("Password changed successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}
