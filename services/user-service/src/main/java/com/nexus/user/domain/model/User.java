package com.nexus.user.domain.model;

import java.time.Instant;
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
    private Boolean active;
    private Instant createdAt;
    private Instant updatedAt;

    // Constructors, Getters and Setters (Normally we'd use Lombok, but this is a pure POJO domain model so we can use Lombok if allowed, or record, or generate them. Let's add @Getter @Setter on class level and import Lombok since it's already in the project).
}
