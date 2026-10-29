package com.nexus.user.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import lombok.*;

/**
 * Domain model – KHÔNG phụ thuộc vào JPA, Spring, hay bất kỳ framework nào.
 * Mapping sang DB do infrastructure layer đảm nhận.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {

    private UUID id;

    private String fullName;
    private String email;
    private String phone;
    private String passwordHash;
    private String role;
    private Integer reputationScore;
    private Integer auctionsWon;
    private Integer totalTx;
    private String gender;
    private String identificationNumber;
    private String address;
    private LocalDate dob;
    private String status;
    private Boolean active;
    private Instant deletedAt;
    private Instant createdAt;
    private Instant updatedAt;
    private String avatarUrl;
    private String bio;
    private String alias;

    public boolean isDeleted() {
        return deletedAt != null || "DELETED".equalsIgnoreCase(status);
    }
}
