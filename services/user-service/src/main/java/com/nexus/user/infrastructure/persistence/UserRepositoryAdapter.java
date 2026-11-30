package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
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
    public Optional<User> findByEmail(String email) {
        return jpaRepository.findByEmail(email).map(this::toDomain);
    }

    @Override
    public boolean existsByPhone(String phone) {
        return jpaRepository.existsByPhone(phone);
    }

    @Override
    public Optional<User> findById(UUID id) {
        return jpaRepository.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<User> findByIdNotDeleted(UUID id) {
        return jpaRepository.findByIdAndDeletedAtIsNull(id).map(this::toDomain);
    }

    @Override
    public Optional<User> findByIdWithLock(UUID id) {
        return jpaRepository.findByIdWithLock(id).map(this::toDomain);
    }

    @Override
    public Optional<User> findByIdNotDeletedWithLock(UUID id) {
        return jpaRepository.findByIdAndDeletedAtIsNullWithLock(id).map(this::toDomain);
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

    @Override
    public Page<User> searchUsers(String keyword, Pageable pageable) {
        return jpaRepository.searchUsers(keyword, pageable).map(this::toDomain);
    }

    @Override
    public long countActiveAdmins() {
        return jpaRepository.countByRoleAndActiveTrueAndDeletedAtIsNull("ADMIN");
    }

    @Override
    public Optional<User> findFirstActiveAdmin() {
        return jpaRepository.findFirstByRoleAndActiveTrueAndDeletedAtIsNull("ADMIN")
                .map(this::toDomain);
    }

    @Override
    public List<User> findAllByIds(Collection<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        return jpaRepository.findAllById(ids).stream()
                .map(this::toDomain)
                .toList();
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
                .identificationNumber(entity.getIdentificationNumber())
                .address(entity.getAddress())
                .dob(entity.getDob())
                .status(entity.getStatus())
                .active(entity.getActive())
                .deletedAt(entity.getDeletedAt())
                .avatarUrl(entity.getAvatarUrl())
                .bio(entity.getBio())
                .alias(entity.getAlias())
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
                .reputationScore(domain.getReputationScore() != null ? domain.getReputationScore() : 100)
                .auctionsWon(domain.getAuctionsWon() != null ? domain.getAuctionsWon() : 0)
                .totalTx(domain.getTotalTx() != null ? domain.getTotalTx() : 0)
                .gender(domain.getGender())
                .identificationNumber(domain.getIdentificationNumber())
                .address(domain.getAddress())
                .dob(domain.getDob())
                .status(domain.getStatus() != null ? domain.getStatus() : "ACTIVE")
                .active(domain.getActive() != null ? domain.getActive() : true)
                .deletedAt(domain.getDeletedAt())
                .avatarUrl(domain.getAvatarUrl())
                .bio(domain.getBio())
                .alias(domain.getAlias())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }
}
