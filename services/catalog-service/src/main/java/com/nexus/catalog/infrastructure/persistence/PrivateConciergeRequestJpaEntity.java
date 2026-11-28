package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "private_concierge_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PrivateConciergeRequestJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "inquiry_code", nullable = false, length = 32, unique = true)
    private String inquiryCode;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    @Column(name = "requester_id", nullable = false)
    private UUID requesterId;

    @Column(name = "contact_name", length = 150)
    private String contactName;

    @Column(name = "contact_phone", length = 30)
    private String contactPhone;

    @Column(name = "contact_email", length = 150)
    private String contactEmail;

    @Column(name = "preferred_contact_method", length = 40)
    private String preferredContactMethod;

    @Column(name = "consultation_topic", length = 50)
    private String consultationTopic;

    @Column(name = "appointment_window", length = 150)
    private String appointmentWindow;

    @Column(name = "budget_range", length = 100)
    private String budgetRange;

    @Column(name = "nda_accepted", nullable = false)
    private boolean ndaAccepted;

    @Column(name = "message", columnDefinition = "TEXT")
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private ConciergeRequestStatus status = ConciergeRequestStatus.NEW;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.status == null) {
            this.status = ConciergeRequestStatus.NEW;
        }
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        if (this.updatedAt == null) {
            this.updatedAt = now;
        }
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
