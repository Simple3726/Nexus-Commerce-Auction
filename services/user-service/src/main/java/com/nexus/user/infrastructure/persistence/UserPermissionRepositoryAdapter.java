package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserPermissionRepository;
import com.nexus.user.domain.model.UserPermission;
import com.nexus.user.domain.model.UserPermissionCode;
import com.nexus.user.domain.model.UserPermissionGrantSource;
import com.nexus.user.domain.model.UserPermissionStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class UserPermissionRepositoryAdapter implements UserPermissionRepository {

    private final UserPermissionJpaRepository jpaRepository;

    @Override
    public List<UserPermission> findByUserIdAndStatus(UUID userId, UserPermissionStatus status) {
        return jpaRepository.findByUserIdAndStatus(userId, status.name()).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<UserPermission> findByUserIdAndPermissionCodeOrderByGrantedAtAscIdAsc(
            UUID userId,
            UserPermissionCode permissionCode
    ) {
        return jpaRepository
                .findByUserIdAndPermissionCodeOrderByGrantedAtAscIdAsc(userId, permissionCode.name())
                .stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public Optional<UserPermission> findByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            UserPermissionCode permissionCode,
            UserPermissionStatus status
    ) {
        return jpaRepository
                .findByUserIdAndPermissionCodeAndStatus(userId, permissionCode.name(), status.name())
                .map(this::toDomain);
    }

    @Override
    public boolean existsByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            UserPermissionCode permissionCode,
            UserPermissionStatus status
    ) {
        return jpaRepository.existsByUserIdAndPermissionCodeAndStatus(
                userId,
                permissionCode.name(),
                status.name()
        );
    }

    @Override
    public long countByPermissionCodeAndStatus(UserPermissionCode permissionCode, UserPermissionStatus status) {
        return jpaRepository.countByPermissionCodeAndStatus(permissionCode.name(), status.name());
    }

    @Override
    public UserPermission saveAndFlush(UserPermission permission) {
        UserPermissionJpaEntity saved = jpaRepository.saveAndFlush(toEntity(permission));
        return toDomain(saved);
    }

    private UserPermission toDomain(UserPermissionJpaEntity entity) {
        return UserPermission.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .permissionCode(UserPermissionCode.valueOf(entity.getPermissionCode()))
                .status(UserPermissionStatus.valueOf(entity.getStatus()))
                .grantSource(UserPermissionGrantSource.valueOf(entity.getGrantSource()))
                .grantedBy(entity.getGrantedBy())
                .grantedAt(entity.getGrantedAt())
                .grantReason(entity.getGrantReason())
                .revokedBy(entity.getRevokedBy())
                .revokedAt(entity.getRevokedAt())
                .revokeReason(entity.getRevokeReason())
                .version(entity.getVersion())
                .build();
    }

    private UserPermissionJpaEntity toEntity(UserPermission domain) {
        return UserPermissionJpaEntity.builder()
                .id(domain.getId())
                .userId(domain.getUserId())
                .permissionCode(domain.getPermissionCode().name())
                .status(domain.getStatus().name())
                .grantSource(domain.getGrantSource() != null
                        ? domain.getGrantSource().name()
                        : UserPermissionGrantSource.ADMIN_GRANT.name())
                .grantedBy(domain.getGrantedBy())
                .grantedAt(domain.getGrantedAt())
                .grantReason(domain.getGrantReason())
                .revokedBy(domain.getRevokedBy())
                .revokedAt(domain.getRevokedAt())
                .revokeReason(domain.getRevokeReason())
                .version(domain.getVersion())
                .build();
    }
}
