package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Adapter – implement port UserRepository bằng JPA.
 * Application layer chỉ biết port, không biết class này.
 */
@Repository
@RequiredArgsConstructor
public class UserRepositoryAdapter implements UserRepository {

    private final UserJpaRepository jpaRepository;

    @Override
    public boolean existsByEmail(String email) {
        return jpaRepository.existsByEmail(email);
    }

    @Override
    public boolean existsByPhone(String phone) {
        // Delegate thẳng xuống Spring Data JPA.
        // Trướng hợp phone == null: bản ghi NULL được phép trùng (SQL NULL != NULL).
        // Chỉ gọi method này khi request.phone() != null ở tầng service.
        return jpaRepository.existsByPhone(phone);
    }

    @Override
    public Optional<User> findById(UUID id) {
        return jpaRepository.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<User> findByEmailOrPhone(String identifier) {
        return jpaRepository.findByEmailOrPhone(identifier, identifier).map(this::toDomain);
    }

    @Override
    public User save(User user) {
        UserJpaEntity entity = toEntity(user);
        UserJpaEntity saved = jpaRepository.save(entity);
        return toDomain(saved);
    }

    private User toDomain(UserJpaEntity entity) {
        if (entity == null) return null;
        return User.builder()
                .id(entity.getId())
                .fullName(entity.getFullName())
                .email(entity.getEmail())
                .phone(entity.getPhone())
                .passwordHash(entity.getPasswordHash())
                .role(entity.getRole())
                .reputationScore(entity.getReputationScore())
                .auctionsWon(entity.getAuctionsWon())
                .totalTx(entity.getTotalTx())
                .gender(entity.getGender())
                .active(entity.getActive())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private UserJpaEntity toEntity(User domain) {
        if (domain == null) return null;
        return UserJpaEntity.builder()
                .id(domain.getId())
                .fullName(domain.getFullName())
                .email(domain.getEmail())
                .phone(domain.getPhone())
                .passwordHash(domain.getPasswordHash())
                .role(domain.getRole())
                .reputationScore(domain.getReputationScore())
                .auctionsWon(domain.getAuctionsWon())
                .totalTx(domain.getTotalTx())
                .gender(domain.getGender())
                .active(domain.getActive())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }
}
