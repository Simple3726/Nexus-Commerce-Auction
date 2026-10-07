package com.nexus.user.application.service;

import com.nexus.user.application.dto.UpdateProfileRequest;
import com.nexus.user.application.dto.UserProfileResponse;

import java.util.UUID;

public interface UserService {

    UserProfileResponse getProfile(UUID userId);

    void updateProfile(UUID userId, UpdateProfileRequest request);
}
