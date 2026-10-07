package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.user.application.dto.UpdateProfileRequest;
import com.nexus.user.application.dto.UserProfileResponse;
import com.nexus.user.application.service.UserService;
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
