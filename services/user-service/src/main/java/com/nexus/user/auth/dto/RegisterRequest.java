package com.nexus.user.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record RegisterRequest(

        String fullName,

        String email,

        String phone,

        String password,

        String sellerType
) {}
