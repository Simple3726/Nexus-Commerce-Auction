package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserPermissionJpaRepository extends JpaRepository<UserPermissionJpaEntity, UUID> {

    List<UserPermissionJpaEntity> findByUserIdAndStatus(UUID userId, String status);

    List<UserPermissionJpaEntity> findByUserIdAndPermissionCodeOrderByGrantedAtAscIdAsc(
            UUID userId,
            String permissionCode
    );

    Optional<UserPermissionJpaEntity> findByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            String permissionCode,
            String status
    );

    boolean existsByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            String permissionCode,
            String status
    );

    long countByPermissionCodeAndStatus(String permissionCode, String status);
}
