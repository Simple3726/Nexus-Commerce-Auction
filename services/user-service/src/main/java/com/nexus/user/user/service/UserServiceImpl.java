package com.nexus.user.user.service;

import com.nexus.user.user.dto.UpdateProfileRequest;
import com.nexus.user.user.dto.UserProfileResponse;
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
