package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.RoleRepository;
import com.nexus.user.domain.model.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Repository
@RequiredArgsConstructor
public class RoleRepositoryAdapter implements RoleRepository {

    private final RoleJpaRepository roleJpaRepository;

    @Override
    public List<Role> findAllSortedByName() {
        return roleJpaRepository.findAll(Sort.by(Sort.Direction.ASC, "name"))
                .stream()
                .map(this::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public Map<String, Long> countAssignedUsersByRoleCode() {
        return roleJpaRepository.countAssignedUsersByRoleCode().stream()
                .collect(Collectors.toMap(RoleJpaRepository.AssignedUserCount::getRoleCode,
                        RoleJpaRepository.AssignedUserCount::getUserCount));
    }

    @Override
    public boolean existsByRoleCode(String roleCode) {
        return roleJpaRepository.existsByRoleCode(roleCode);
    }

    @Override
    public Optional<Role> findById(UUID id) {
        return roleJpaRepository.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<Role> findByRoleCode(String roleCode) {
        return roleJpaRepository.findByRoleCode(roleCode).map(this::toDomain);
    }

    @Override
    public Role save(Role role) {
        RoleJpaEntity entity = toEntity(role);
        RoleJpaEntity saved = roleJpaRepository.save(entity);
        return toDomain(saved);
    }

    private Role toDomain(RoleJpaEntity entity) {
        if (entity == null) return null;
        List<String> privileges = entity.getPermissions() != null
                ? entity.getPermissions().stream().map(RolePermissionJpaEntity::getPermission).collect(Collectors.toList())
                : new ArrayList<>();

        return Role.builder()
                .id(entity.getId())
                .name(entity.getName())
                .roleCode(entity.getRoleCode())
                .description(entity.getDescription())
                .permissions(privileges)
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private RoleJpaEntity toEntity(Role domain) {
        if (domain == null) return null;
        RoleJpaEntity entity = RoleJpaEntity.builder()
                .id(domain.getId())
                .name(domain.getName())
                .roleCode(domain.getRoleCode())
                .description(domain.getDescription())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();

        if (domain.getPermissions() != null) {
            List<RolePermissionJpaEntity> permissions = domain.getPermissions().stream()
                    .map(perm -> RolePermissionJpaEntity.builder()
                            .role(entity)
                            .permission(perm)
                            .build())
                    .collect(Collectors.toList());
            entity.setPermissions(permissions);
        }
        return entity;
    }
}
