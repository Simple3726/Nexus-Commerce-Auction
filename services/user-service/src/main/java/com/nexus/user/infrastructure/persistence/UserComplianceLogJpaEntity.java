package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_compliance_logs", schema = "user_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserComplianceLogJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "incident", nullable = false)
    private String incident;

    @Column(name = "classification", nullable = false, length = 100)
    @Builder.Default
    private String classification = "KYC / AML Tier-2";

    @Column(name = "outcome", nullable = false, length = 60)
    @Builder.Default
    private String outcome = "VERIFIED";

    @Column(name = "auditor", nullable = false, length = 100)
    @Builder.Default
    private String auditor = "SYS-COMPLIANCE";

    @Column(name = "icon", nullable = false, length = 50)
    @Builder.Default
    private String icon = "verified";

    @Column(name = "is_primary", nullable = false)
    @Builder.Default
    private Boolean isPrimary = false;

    @Column(name = "reference_id", length = 100)
    private String referenceId;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
