package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record UserProfileResponse(
        UUID id,
        String fullName,
        String email,
        String phone,
        String gender,
        String identificationNumber,
        String address,
        LocalDate dob,
        String role,
        Integer trustScore,
        Integer auctionsWon,
        Integer totalTx,
        String avatarUrl,
        String bio,
        String alias,
        String storeName,
        List<UserAddressResponse> addresses,
        List<UserPaymentMethodResponse> paymentMethods
) {
    @JsonCreator
    public UserProfileResponse {
    }

    public UserProfileResponse(UUID id, String fullName, String email, String phone, String gender,
                               String identificationNumber, String address, LocalDate dob, String role,
                               Integer trustScore, Integer auctionsWon, Integer totalTx) {
        this(id, fullName, email, phone, gender, identificationNumber, address, dob, role, trustScore, auctionsWon, totalTx, null, null, null, null, null, null);
    }

    public UserProfileResponse(UUID id, String fullName, String email, String phone, String gender,
                               String identificationNumber, String address, LocalDate dob, String role,
                               Integer trustScore, Integer auctionsWon, Integer totalTx,
                               String avatarUrl, String bio) {
        this(id, fullName, email, phone, gender, identificationNumber, address, dob, role, trustScore, auctionsWon, totalTx, avatarUrl, bio, null, null, null, null);
    }

    public UserProfileResponse(UUID id, String fullName, String email, String phone, String gender,
                               String identificationNumber, String address, LocalDate dob, String role,
                               Integer trustScore, Integer auctionsWon, Integer totalTx,
                               String avatarUrl, String bio, String alias) {
        this(id, fullName, email, phone, gender, identificationNumber, address, dob, role, trustScore, auctionsWon, totalTx, avatarUrl, bio, alias, null, null, null);
    }

    public UserProfileResponse(UUID id, String fullName, String email, String phone, String gender,
                               String identificationNumber, String address, LocalDate dob, String role,
                               Integer trustScore, Integer auctionsWon, Integer totalTx,
                               String avatarUrl, String bio, String alias,
                               List<UserAddressResponse> addresses) {
        this(id, fullName, email, phone, gender, identificationNumber, address, dob, role, trustScore, auctionsWon, totalTx, avatarUrl, bio, alias, null, addresses, null);
    }

    public UserProfileResponse(UUID id, String fullName, String email, String phone, String gender,
                               String identificationNumber, String address, LocalDate dob, String role,
                               Integer trustScore, Integer auctionsWon, Integer totalTx,
                               String avatarUrl, String bio, String alias,
                               List<UserAddressResponse> addresses,
                               List<UserPaymentMethodResponse> paymentMethods) {
        this(id, fullName, email, phone, gender, identificationNumber, address, dob, role, trustScore, auctionsWon, totalTx, avatarUrl, bio, alias, null, addresses, paymentMethods);
    }

    @JsonProperty("storeName")
    public String getStoreNameCamel() {
        return storeName;
    }

    @JsonProperty("paymentMethods")
    public List<UserPaymentMethodResponse> getPaymentMethodsCamel() {
        return paymentMethods;
    }
}
