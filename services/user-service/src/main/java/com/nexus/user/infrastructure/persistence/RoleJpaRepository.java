package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface RoleJpaRepository extends JpaRepository<RoleJpaEntity, UUID> {

    boolean existsByRoleCode(String roleCode);

    Optional<RoleJpaEntity> findByRoleCode(String roleCode);
}
