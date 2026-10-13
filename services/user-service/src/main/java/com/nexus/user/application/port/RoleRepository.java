package com.nexus.user.application.port;

import com.nexus.user.domain.model.Role;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoleRepository {

    List<Role> findAllSortedByName();

    boolean existsByRoleCode(String roleCode);

    Optional<Role> findById(UUID id);

    Optional<Role> findByRoleCode(String roleCode);

    Role save(Role role);
}
