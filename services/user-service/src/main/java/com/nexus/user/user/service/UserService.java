package com.nexus.user.user.service;

import com.nexus.user.user.dto.UpdateProfileRequest;
import com.nexus.user.user.dto.UserProfileResponse;

import java.util.UUID;

public interface UserService {

    UserProfileResponse getProfile(UUID userId);

    void updateProfile(UUID userId, UpdateProfileRequest request);
}
