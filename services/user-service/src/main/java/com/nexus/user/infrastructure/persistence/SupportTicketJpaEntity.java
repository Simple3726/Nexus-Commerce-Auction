package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "support_ticket", schema = "user_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SupportTicketJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "ticket_id", nullable = false, updatable = false)
    private UUID ticketId;

    @Column(name = "ticket_number", nullable = false, unique = true, length = 50)
    private String ticketNumber;

    @Column(name = "subject", nullable = false)
    private String subject;

    @Column(name = "category", nullable = false, length = 50)
    @Builder.Default
    private String category = "GENERAL_INQUIRY";

    @Column(name = "priority", nullable = false, length = 20)
    @Builder.Default
    private String priority = "MEDIUM";

    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "OPEN";

    @Column(name = "assigned_to", length = 100)
    private String assignedTo;

    @Column(name = "assignee_id")
    private UUID assigneeId;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "user_role", length = 30)
    @Builder.Default
    private String userRole = "BUYER";

    @Column(name = "user_phone", length = 30)
    private String userPhone;

    @Column(name = "reference_code", length = 100)
    private String referenceCode;

    @Column(name = "auction_id")
    private UUID auctionId;

    @Column(name = "user_name", nullable = false, length = 100)
    private String userName;

    @Column(name = "user_email", nullable = false, length = 150)
    private String userEmail;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "attachments", columnDefinition = "TEXT")
    @Builder.Default
    private String attachments = "[]";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
