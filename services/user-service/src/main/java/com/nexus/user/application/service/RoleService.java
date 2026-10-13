package com.nexus.user.application.service;

import com.nexus.user.application.dto.CreateRoleRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.RoleResponse;

import java.util.List;

public interface RoleService {

    List<RoleResponse> getAllRoles();

    IdResponse createRole(CreateRoleRequest request);
}
