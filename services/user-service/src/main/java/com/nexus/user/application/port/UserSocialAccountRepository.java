package com.nexus.user.application.port;

import com.nexus.user.domain.model.UserSocialAccount;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Port (interface) cho quản lý tài khoản mạng xã hội liên kết.
 * Application layer định nghĩa, infrastructure layer implement.
 */
public interface UserSocialAccountRepository {

    Optional<UserSocialAccount> findByProviderAndProviderUserId(String provider, String providerUserId);

    List<UserSocialAccount> findAllByUserId(UUID userId);

    UserSocialAccount save(UserSocialAccount userSocialAccount);
}
