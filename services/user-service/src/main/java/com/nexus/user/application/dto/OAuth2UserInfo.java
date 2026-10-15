package com.nexus.user.application.dto;

import com.nexus.user.domain.model.AuthProvider;

/**
 * DTO chuẩn hóa thông tin người dùng được trích xuất từ token của các nhà cung cấp bên thứ 3.
 */
public record OAuth2UserInfo(
        AuthProvider provider,
        String providerUserId,
        String email,
        String name,
        String avatarUrl,
        boolean emailVerified
) {}
