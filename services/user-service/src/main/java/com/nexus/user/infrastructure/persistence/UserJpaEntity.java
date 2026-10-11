package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * JPA entity – chỉ tồn tại trong infrastructure layer.
 * Mapping sang/từ domain model User bởi UserMapper.
 */
@Entity
@Table(name = "users")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 200)
    private String email;

    @Column(unique = true, length = 20)
    private String phone;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(nullable = false, length = 20)
    private String role; // BUYER, SELLER, ADMIN

    @Column(name = "reputation_score", nullable = false)
    private Integer reputationScore;

    @Column(name = "auctions_won", nullable = false)
    private Integer auctionsWon;

    @Column(name = "total_tx", nullable = false)
    private Integer totalTx;

    @Column(length = 10)
    private String gender;

    @Column(nullable = false)
    private Boolean active;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
        if (role == null) role = "BUYER";
        if (reputationScore == null) reputationScore = 100;
        if (auctionsWon == null) auctionsWon = 0;
        if (totalTx == null) totalTx = 0;
        if (active == null) active = true;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}
