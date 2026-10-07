package com.nexus.user.auth.dto;

public record LoginRequest(

        String identifier,

        String password
) {}
