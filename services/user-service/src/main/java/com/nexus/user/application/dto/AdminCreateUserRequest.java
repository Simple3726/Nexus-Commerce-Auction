package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminCreateUserRequest(
        @NotBlank(message = "Full name must not be blank")
        @Size(max = 120, message = "Full name must not exceed 120 characters")
        String fullName,

        @NotBlank(message = "Email must not be blank")
        @Email(message = "Email format is invalid")
        @Size(max = 200, message = "Email must not exceed 200 characters")
        String email,

        @Pattern(regexp = "^$|^(0|\\+84)[3|5|7|8|9][0-9]{8}$", message = "Phone number must be a valid Vietnamese phone number")
        String phone,

        @NotBlank(message = "Password must not be blank")
        @Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters")
        String password,

        String role,

        String status,

        String gender,

        @Size(max = 255, message = "Address must not exceed 255 characters")
        String address,

        LocalDate dob,

        @Size(max = 30, message = "Identification number must not exceed 30 characters")
        String identificationNumber
) {}
