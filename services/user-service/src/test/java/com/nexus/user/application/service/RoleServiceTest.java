package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.CreateRoleRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.RoleResponse;
import com.nexus.user.application.port.RoleRepository;
import com.nexus.user.domain.model.Role;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoleServiceTest {

    @Mock
    private RoleRepository roleRepository;

    @InjectMocks
    private RoleServiceImpl roleService;

    @Test
    @DisplayName("UC-US-10: Get roles list sorted by name")
    void getAllRoles_success() {
        Role role = Role.builder()
                .id(UUID.randomUUID())
                .name("ADMIN")
                .roleCode("ADMIN")
                .description("System Admin")
                .permissions(List.of("PRODUCT.CREATE", "ROLE.MANAGE"))
                .build();

        Role unassigned = Role.builder().name("AUDITOR").roleCode("AUDITOR").build();
        when(roleRepository.findAllSortedByName()).thenReturn(List.of(role, unassigned));
        when(roleRepository.countAssignedUsersByRoleCode()).thenReturn(Map.of("ADMIN", 3L));

        List<RoleResponse> res = roleService.getAllRoles();

        assertEquals(2, res.size());
        assertEquals("ADMIN", res.get(0).name());
        assertEquals(2, res.get(0).permissions().size());
        assertEquals(3L, res.get(0).assignedUsersCount());
        assertEquals(0L, res.get(1).assignedUsersCount());
    }

    @Test
    @DisplayName("UC-US-08: Create new role with specified privileges successfully")
    void createRole_withPrivileges_success() {
        UUID roleId = UUID.randomUUID();
        when(roleRepository.existsByRoleCode("MODERATOR")).thenReturn(false);
        when(roleRepository.save(any(Role.class))).thenAnswer(inv -> {
            Role r = inv.getArgument(0);
            r.setId(roleId);
            return r;
        });

        CreateRoleRequest req = new CreateRoleRequest("Moderator", "MODERATOR", "Content Mod", List.of("PRODUCT.VIEW", "PRODUCT.UPDATE"));
        IdResponse res = roleService.createRole(req);

        assertEquals(roleId, res.id());
        verify(roleRepository).save(argThat(r -> r.getPermissions().contains("PRODUCT.VIEW")));
    }

    @Test
    @DisplayName("UC-US-08 / BR-2: Create role without privileges defaults to READ_ONLY")
    void createRole_emptyPrivileges_assignsReadOnly() {
        UUID roleId = UUID.randomUUID();
        when(roleRepository.existsByRoleCode("GUEST_ROLE")).thenReturn(false);
        when(roleRepository.save(any(Role.class))).thenAnswer(inv -> {
            Role r = inv.getArgument(0);
            r.setId(roleId);
            return r;
        });

        CreateRoleRequest req = new CreateRoleRequest("Guest Role", "GUEST_ROLE", "Guest desc", null);
        IdResponse res = roleService.createRole(req);

        assertEquals(roleId, res.id());
        verify(roleRepository).save(argThat(r -> r.getPermissions().contains("READ_ONLY")));
    }

    @Test
    @DisplayName("UC-US-08 / BR-1: Create role with duplicate code throws USR_ROLE_ALREADY_EXISTS")
    void createRole_duplicateRoleCode_throwsException() {
        when(roleRepository.existsByRoleCode("ADMIN")).thenReturn(true);

        CreateRoleRequest req = new CreateRoleRequest("Admin Duplicate", "ADMIN", "desc", List.of());

        BusinessException ex = assertThrows(BusinessException.class, () -> roleService.createRole(req));
        assertEquals(UserErrorCode.USR_ROLE_ALREADY_EXISTS, ex.getErrorCode());
        verify(roleRepository, never()).save(any());
    }
}
