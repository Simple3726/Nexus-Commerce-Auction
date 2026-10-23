package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UpdateProfileRequest(
        @Size(max = 120, message = "Full name must not exceed 120 characters")
        String fullName,

        String gender,

        @Size(max = 255, message = "Address must not exceed 255 characters")
        String address,

        LocalDate dob,

        @Email(message = "Email format is invalid")
        @Size(max = 200, message = "Email must not exceed 200 characters")
        String email
) {}
