package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;

import java.util.UUID;

public interface UserService {

    // Profile (APIs 1, 2)
    UserProfileResponse getProfile(UUID userId);

    PublicUserProfileResponse getPublicProfile(UUID userId);

    SellerStoreResponse getSellerStore(UUID sellerId);

    IdResponse updateProfile(UUID userId, UpdateProfileRequest request);

    void changePassword(UUID userId, ChangePasswordRequest request);

    // Admin User Management (APIs 3, 4, 5, 6)
    IdResponse createUser(UUID adminId, AdminCreateUserRequest request);

    AdminUserPageResponse searchUsers(int page, int limit, String keyword);

    AdminUserDetailResponse getUserById(UUID id);

    void updateUser(UUID adminId, UUID targetUserId, AdminUpdateUserRequest request);

    void softDeleteUser(UUID adminId, UUID targetUserId);
}
