package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.CreateRoleRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.RoleResponse;
import com.nexus.user.application.service.RoleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/roles")
@RequiredArgsConstructor
@Tag(name = "Admin Role Management", description = "Role & Privilege Management APIs (SRS 3.1.1.2, UC-US-08..10)")
public class AdminRoleController {

    private final RoleService roleService;

    @GetMapping
    @Operation(summary = "Quản trị danh sách vai trò (Roles)", description = "Lấy danh sách vai trò và quyền hạn (mặc định sắp xếp theo tên vai trò)")
    public ApiResponse<List<RoleResponse>> listRoles() {
        List<RoleResponse> response = roleService.getAllRoles();
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Tạo vai trò mới", description = "Tạo vai trò mới kèm danh sách privileges (mặc định READ_ONLY nếu để trống)")
    public ApiResponse<IdResponse> createRole(@Valid @RequestBody CreateRoleRequest request) {
        IdResponse response = roleService.createRole(request);
        return ApiResponse.ok("Role created successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
