package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoleJpaRepository extends JpaRepository<RoleJpaEntity, UUID> {

    interface AssignedUserCount {
        String getRoleCode();

        Long getUserCount();
    }

    @Query("""
            SELECT u.role AS roleCode, COUNT(u) AS userCount
            FROM UserJpaEntity u
            WHERE u.deletedAt IS NULL
            GROUP BY u.role
            """)
    List<AssignedUserCount> countAssignedUsersByRoleCode();

    boolean existsByRoleCode(String roleCode);

    Optional<RoleJpaEntity> findByRoleCode(String roleCode);
}
