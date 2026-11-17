package com.nexus.user.application.port;

import com.nexus.user.domain.model.UserPermission;
import com.nexus.user.domain.model.UserPermissionCode;
import com.nexus.user.domain.model.UserPermissionStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Application port for user permission persistence (Clean Architecture boundary).
 */
public interface UserPermissionRepository {

    List<UserPermission> findByUserIdAndStatus(UUID userId, UserPermissionStatus status);

    List<UserPermission> findByUserIdAndPermissionCodeOrderByGrantedAtAscIdAsc(
            UUID userId,
            UserPermissionCode permissionCode
    );

    Optional<UserPermission> findByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            UserPermissionCode permissionCode,
            UserPermissionStatus status
    );

    boolean existsByUserIdAndPermissionCodeAndStatus(
            UUID userId,
            UserPermissionCode permissionCode,
            UserPermissionStatus status
    );

    long countByPermissionCodeAndStatus(UserPermissionCode permissionCode, UserPermissionStatus status);

    UserPermission saveAndFlush(UserPermission permission);
}
