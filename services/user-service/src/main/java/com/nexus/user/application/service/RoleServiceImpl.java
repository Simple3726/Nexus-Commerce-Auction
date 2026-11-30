package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.CreateRoleRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.RoleResponse;
import com.nexus.user.application.port.RoleRepository;
import com.nexus.user.domain.model.Role;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class RoleServiceImpl implements RoleService {

    private final RoleRepository roleRepository;

    @Override
    @Transactional(readOnly = true)
    public List<RoleResponse> getAllRoles() {
        // SRS 3.1.1.2.3 & UC-US-10 BR-1: Mặc định sắp xếp theo role name
        Map<String, Long> assignedUsersByRole = roleRepository.countAssignedUsersByRoleCode();
        return roleRepository.findAllSortedByName().stream()
                .map(role -> toResponse(role, assignedUsersByRole.getOrDefault(role.getRoleCode(), 0L)))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public IdResponse createRole(CreateRoleRequest request) {
        String roleCode = request.roleCode().trim().toUpperCase();

        // Ràng buộc kiểm tra trùng mã vai trò (SRS 3.1.1.2.1, UC-US-08 BR-1)
        if (roleRepository.existsByRoleCode(roleCode)) {
            throw new BusinessException(UserErrorCode.USR_ROLE_ALREADY_EXISTS);
        }

        // Ràng buộc đặc quyền mặc định: DEFAULT_ROLE_PRIVILEGES = READ_ONLY (SRS 2.6, UC-US-08 BR-2)
        List<String> privileges = request.privileges();
        if (privileges == null || privileges.isEmpty()) {
            privileges = List.of("READ_ONLY");
        }

        Role role = Role.builder()
                .name(request.name().trim())
                .roleCode(roleCode)
                .description(request.description())
                .permissions(new ArrayList<>(privileges))
                .build();

        Role saved = roleRepository.save(role);
        return new IdResponse(saved.getId());
    }

    private RoleResponse toResponse(Role role, long assignedUsersCount) {
        return new RoleResponse(
                role.getId(),
                role.getName(),
                role.getRoleCode(),
                role.getDescription(),
                role.getPermissions() != null ? role.getPermissions() : List.of(),
                assignedUsersCount
        );
    }
}
