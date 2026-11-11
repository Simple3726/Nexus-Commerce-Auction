package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "admin_audit_logs", schema = "user_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AdminAuditLogJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "action", nullable = false, length = 100)
    private String action;

    @Column(name = "service", nullable = false, length = 60)
    @Builder.Default
    private String service = "user-service";

    @Column(name = "category", nullable = false, length = 40)
    @Builder.Default
    private String category = "auth";

    @Column(name = "actor_id", length = 100)
    private String actorId;

    @Column(name = "actor_name", nullable = false, length = 150)
    @Builder.Default
    private String actorName = "System Administrator";

    @Column(name = "actor_role", nullable = false, length = 60)
    @Builder.Default
    private String actorRole = "ADMIN";

    @Column(name = "ip_address", nullable = false, length = 60)
    @Builder.Default
    private String ipAddress = "127.0.0.1";

    @Column(name = "location", nullable = false, length = 100)
    @Builder.Default
    private String location = "Ho Chi Minh City, VN";

    @Column(name = "target_type", length = 60)
    private String targetType;

    @Column(name = "target_id", length = 100)
    private String targetId;

    @Column(name = "payload", nullable = false, columnDefinition = "TEXT")
    @Builder.Default
    private String payload = "{}";

    @Column(name = "sha256_hash", nullable = false, length = 128)
    private String sha256Hash;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
