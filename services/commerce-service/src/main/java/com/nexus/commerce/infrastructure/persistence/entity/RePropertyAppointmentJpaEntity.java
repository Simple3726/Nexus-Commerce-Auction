package com.nexus.commerce.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "re_property_appointment", schema = "commerce_svc")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RePropertyAppointmentJpaEntity {

    @Id
    @Column(name = "appointment_id", length = 50, nullable = false, updatable = false)
    private String appointmentId;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "property_id", length = 50, nullable = false)
    private String propertyId;

    @Column(name = "property_title", length = 255, nullable = false)
    private String propertyTitle;

    @Column(name = "agent_id")
    private UUID agentId;

    @Column(name = "agent_name", length = 255)
    private String agentName;

    @Column(name = "agent_phone", length = 50)
    private String agentPhone;

    @Column(name = "scheduled_date", nullable = false)
    private LocalDate scheduledDate;

    @Column(name = "time_slot", length = 30, nullable = false)
    private String timeSlot;

    @Column(name = "visit_type", length = 30, nullable = false)
    private String visitType;

    @Column(name = "note", columnDefinition = "TEXT")
    private String note;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "reschedule_reason", columnDefinition = "TEXT")
    private String rescheduleReason;

    @Column(name = "rescheduled_at")
    private Instant rescheduledAt;

    @Column(name = "cancel_reason", columnDefinition = "TEXT")
    private String cancelReason;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
