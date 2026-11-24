package com.nexus.user.infrastructure.address;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "address_verification_audit_log")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AddressVerificationAuditLogJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "target_type", nullable = false, length = 40)
    private String targetType;

    @Column(name = "target_id")
    private UUID targetId;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "rollout_mode", nullable = false, length = 20)
    private String rolloutMode;

    @Column(name = "action_type", nullable = false, length = 30)
    private String actionType;

    @Column(name = "verification_status", nullable = false, length = 30)
    private String verificationStatus;

    @Column(name = "failure_reason", length = 64)
    private String failureReason;

    @Column(name = "provider", length = 40)
    private String provider;

    @Column(name = "location_precision", length = 40)
    private String locationPrecision;

    @Column(name = "spatial_verification_status", length = 40)
    private String spatialVerificationStatus;

    @Column(name = "province_code", length = 32)
    private String provinceCode;

    @Column(name = "ward_code", length = 32)
    private String wardCode;

    @Column(name = "blocked", nullable = false)
    private Boolean blocked;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (blocked == null) {
            blocked = false;
        }
    }
}
