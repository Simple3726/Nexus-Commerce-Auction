package com.nexus.user.user.dto;

public record UpdateProfileRequest(

        String fullName,

        String phone,

        String gender
) {}
