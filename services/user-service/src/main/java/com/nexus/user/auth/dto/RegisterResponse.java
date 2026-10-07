package com.nexus.user.auth.dto;

public record RegisterResponse(

        String userId,

        String email,

        String role
) {}
