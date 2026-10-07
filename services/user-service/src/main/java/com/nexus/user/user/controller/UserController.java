package com.nexus.user.user.controller;

import com.nexus.common.api.ApiResponse;
import com.nexus.user.user.dto.UpdateProfileRequest;
import com.nexus.user.user.dto.UserProfileResponse;
import com.nexus.user.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    public ApiResponse<UserProfileResponse> getProfile(Authentication auth) {
        // TODO
        return null;
    }

    @PutMapping("/me")
    public ApiResponse<Void> updateProfile(Authentication auth,
                                           @Valid @RequestBody UpdateProfileRequest request) {
        // TODO
        return null;
    }
}
