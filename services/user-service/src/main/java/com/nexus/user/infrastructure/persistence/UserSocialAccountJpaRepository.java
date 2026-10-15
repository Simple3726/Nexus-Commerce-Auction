package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Spring Data JPA Repository cho bảng user_social_accounts. */
public interface UserSocialAccountJpaRepository extends JpaRepository<UserSocialAccountJpaEntity, UUID> {

    Optional<UserSocialAccountJpaEntity> findByProviderAndProviderUserId(String provider, String providerUserId);

    List<UserSocialAccountJpaEntity> findAllByUserId(UUID userId);

    boolean existsByProviderAndProviderUserId(String provider, String providerUserId);
}
