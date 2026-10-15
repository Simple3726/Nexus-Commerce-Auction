package com.nexus.user.domain.model;

import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain model đại diện cho liên kết tài khoản bên thứ 3 (OAuth2: Google, Facebook, etc.).
 * Không phụ thuộc vào bất kỳ framework hay JPA nào.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserSocialAccount {

    private UUID id;
    private UUID userId;
    private String provider;
    private String providerUserId;
    private String email;
    private String avatarUrl;
    private Instant createdAt;
    private Instant updatedAt;
}
