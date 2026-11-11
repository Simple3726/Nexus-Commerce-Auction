package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_activity_logs", schema = "user_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserActivityLogJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "action", nullable = false)
    private String action;

    @Column(name = "sub_text")
    private String subText;

    @Column(name = "telemetry", nullable = false, length = 150)
    @Builder.Default
    private String telemetry = "14.241.112.89 • VNPT AS45899";

    @Column(name = "environment", nullable = false, length = 150)
    @Builder.Default
    private String environment = "Web Client (Chrome / Windows)";

    @Column(name = "icon", nullable = false, length = 50)
    @Builder.Default
    private String icon = "history";

    @Column(name = "icon_primary", nullable = false)
    @Builder.Default
    private Boolean iconPrimary = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
