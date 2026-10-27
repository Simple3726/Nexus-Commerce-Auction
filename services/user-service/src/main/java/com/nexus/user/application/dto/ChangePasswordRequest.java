package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request đổi mật khẩu của tài khoản đang đăng nhập.
 * POST /api/v1/users/change-password
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ChangePasswordRequest(
        @JsonProperty("old_password")
        @JsonAlias({"current_password", "currentPassword", "oldPassword"})
        @NotBlank(message = "Old password must not be blank")
        String oldPassword,

        @JsonProperty("new_password")
        @JsonAlias("newPassword")
        @NotBlank(message = "New password must not be blank")
        @Size(min = 8, max = 100, message = "New password must be between 8 and 100 characters")
        String newPassword,

        @JsonProperty("confirm_password")
        @JsonAlias("confirmPassword")
        String confirmPassword
) {
    public ChangePasswordRequest(String oldPassword, String newPassword) {
        this(oldPassword, newPassword, null);
    }

    /** Backward-compatible helper method */
    public String currentPassword() {
        return oldPassword;
    }
}
