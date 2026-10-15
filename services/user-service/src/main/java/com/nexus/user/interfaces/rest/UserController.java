package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.ChangePasswordRequest;
import com.nexus.user.application.dto.IdResponse;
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

    @GetMapping({"/profile", "/me"})
    @Operation(summary = "Xem hồ sơ cá nhân", description = "Lấy thông tin profile của user đang đăng nhập")
    public ApiResponse<UserProfileResponse> getProfile(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        UserProfileResponse response = userService.getProfile(userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping({"/profile", "/me"})
    @Operation(summary = "Cập nhật hồ sơ cá nhân", description = "Cập nhật các thông tin cơ bản: full_name, gender, address, dob")
    public ApiResponse<IdResponse> updateProfile(Authentication auth,
                                                 @Valid @RequestBody UpdateProfileRequest request) {
        UUID userId = CurrentUser.id(auth);
        IdResponse response = userService.updateProfile(userId, request);
        return ApiResponse.ok("Profile updated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Đổi mật khẩu cá nhân", description = "Đổi mật khẩu tài khoản người dùng đang đăng nhập (PROFILE.CHANGE_PASSWORD)")
    public ApiResponse<Void> changePassword(Authentication auth,
                                            @Valid @RequestBody ChangePasswordRequest request) {
        UUID userId = CurrentUser.id(auth);
        userService.changePassword(userId, request);
        return ApiResponse.okMsg("Password changed successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}
