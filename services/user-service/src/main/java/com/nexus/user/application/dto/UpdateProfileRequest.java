package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UpdateProfileRequest(
        @Size(max = 120, message = "Full name must not exceed 120 characters")
        String fullName,

        @Size(max = 60, message = "Alias must not exceed 60 characters")
        String alias,

        @Size(max = 120, message = "Store name must not exceed 120 characters")
        @JsonAlias({"store_name", "storeName"})
        String storeName,

        String gender,

        @Size(max = 255, message = "Address must not exceed 255 characters")
        String address,

        LocalDate dob,

        @Email(message = "Email format is invalid")
        @Size(max = 200, message = "Email must not exceed 200 characters")
        String email,

        @Pattern(regexp = "^$|^(?:(?:\\+?84|84|0)[\\s\\-()./]*\\d(?:[\\s\\-()./]*\\d){7,9}|\\+?[1-9](?:[\\s\\-()./]*\\d){8,14})$", message = "Phone number must be a valid phone number")
        String phone,

        @JsonProperty("avatar_url")
        @JsonAlias({"avatar", "avatarUrl", "avatar_url"})
        String avatarUrl,

        @Size(max = 2000, message = "Bio must not exceed 2000 characters")
        String bio
) {
    @JsonCreator
    public UpdateProfileRequest {
    }

    public UpdateProfileRequest(String fullName, String alias, String gender, String address, LocalDate dob, String email, String phone, String avatarUrl, String bio) {
        this(fullName, alias, null, gender, address, dob, email, phone, avatarUrl, bio);
    }

    public UpdateProfileRequest(String fullName, String gender, String address, LocalDate dob, String email) {
        this(fullName, null, null, gender, address, dob, email, null, null, null);
    }

    public UpdateProfileRequest(String fullName, String gender, String address, LocalDate dob, String email, String phone) {
        this(fullName, null, null, gender, address, dob, email, phone, null, null);
    }
}
