package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.AdminUpdateUserRequest;
import com.nexus.user.application.dto.AdminUserDetailResponse;
import com.nexus.user.application.dto.AdminUserPageResponse;
import com.nexus.user.application.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
@Tag(name = "Admin User Management", description = "Admin User Management APIs (SRS 3.1.1.1, UC-US-03..06)")
public class AdminUserController {

    private final UserService userService;

    @GetMapping
    @Operation(summary = "Quản lý danh sách người dùng (Admin)", description = "Tìm kiếm, lọc và phân trang người dùng (mặc định sắp xếp theo full_name)")
    public ApiResponse<AdminUserPageResponse> listUsers(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String keyword) {
        AdminUserPageResponse response = userService.searchUsers(page, limit, keyword);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem chi tiết người dùng (Admin)", description = "Xem đầy đủ thông tin chi tiết của một người dùng theo ID")
    public ApiResponse<AdminUserDetailResponse> getUserDetail(@PathVariable UUID id) {
        AdminUserDetailResponse response = userService.getUserById(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Cập nhật thông tin người dùng (Admin)", description = "Cập nhật vai trò và trạng thái tài khoản của người dùng")
    public ApiResponse<Void> updateUser(
            Authentication auth,
            @PathVariable UUID id,
            @Valid @RequestBody AdminUpdateUserRequest request) {
        UUID adminId = CurrentUser.id(auth);
        userService.updateUser(adminId, id, request);
        return ApiResponse.okMsg("User updated successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Xóa mềm tài khoản người dùng (Admin)", description = "Thực hiện soft delete tài khoản người dùng")
    public ApiResponse<Void> deleteUser(
            Authentication auth,
            @PathVariable UUID id) {
        UUID adminId = CurrentUser.id(auth);
        userService.softDeleteUser(adminId, id);
        return ApiResponse.okMsg("User soft deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}
