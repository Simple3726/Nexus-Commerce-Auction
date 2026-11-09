package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RePropertyAppointmentJpaEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RePropertyAppointmentSpringDataRepository extends JpaRepository<RePropertyAppointmentJpaEntity, String> {

    Page<RePropertyAppointmentJpaEntity> findByBuyerIdOrderByScheduledDateDescCreatedAtDesc(UUID buyerId, Pageable pageable);

    Page<RePropertyAppointmentJpaEntity> findByBuyerIdAndStatusIgnoreCaseOrderByScheduledDateDescCreatedAtDesc(
            UUID buyerId,
            String status,
            Pageable pageable
    );

    List<RePropertyAppointmentJpaEntity> findByPropertyIdAndScheduledDateAndStatusNotIgnoreCase(
            String propertyId,
            LocalDate scheduledDate,
            String excludedStatus
    );

    boolean existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
            String propertyId,
            LocalDate scheduledDate,
            String timeSlot,
            String excludedStatus
    );

    Optional<RePropertyAppointmentJpaEntity> findByAppointmentIdAndBuyerId(String appointmentId, UUID buyerId);
}
