package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserSocialAccountRepository;
import com.nexus.user.domain.model.UserSocialAccount;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Adapter – hiện thực hóa port UserSocialAccountRepository bằng JPA.
 */
@Repository
@RequiredArgsConstructor
public class UserSocialAccountRepositoryAdapter implements UserSocialAccountRepository {

    private final UserSocialAccountJpaRepository jpaRepository;

    @Override
    public Optional<UserSocialAccount> findByProviderAndProviderUserId(String provider, String providerUserId) {
        return jpaRepository.findByProviderAndProviderUserId(provider, providerUserId).map(this::toDomain);
    }

    @Override
    public List<UserSocialAccount> findAllByUserId(UUID userId) {
        return jpaRepository.findAllByUserId(userId).stream().map(this::toDomain).toList();
    }

    @Override
    public UserSocialAccount save(UserSocialAccount domain) {
        UserSocialAccountJpaEntity entity = toEntity(domain);
        UserSocialAccountJpaEntity saved = jpaRepository.save(entity);
        return toDomain(saved);
    }

    private UserSocialAccount toDomain(UserSocialAccountJpaEntity entity) {
        if (entity == null) return null;
        return UserSocialAccount.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .provider(entity.getProvider())
                .providerUserId(entity.getProviderUserId())
                .email(entity.getEmail())
                .avatarUrl(entity.getAvatarUrl())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private UserSocialAccountJpaEntity toEntity(UserSocialAccount domain) {
        if (domain == null) return null;
        return UserSocialAccountJpaEntity.builder()
                .id(domain.getId())
                .userId(domain.getUserId())
                .provider(domain.getProvider())
                .providerUserId(domain.getProviderUserId())
                .email(domain.getEmail())
                .avatarUrl(domain.getAvatarUrl())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }
}
