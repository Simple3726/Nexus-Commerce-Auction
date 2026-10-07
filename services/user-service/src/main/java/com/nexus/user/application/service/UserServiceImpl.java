package com.nexus.user.application.service;

import com.nexus.user.application.dto.UpdateProfileRequest;
import com.nexus.user.application.dto.UserProfileResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    @Override
    public UserProfileResponse getProfile(UUID userId) {
        // TODO
        return null;
    }

    @Override
    public void updateProfile(UUID userId, UpdateProfileRequest request) {
        // TODO
    }
}
