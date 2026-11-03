package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SupportTicketJpaRepository extends JpaRepository<SupportTicketJpaEntity, UUID> {
    Optional<SupportTicketJpaEntity> findByTicketNumberIgnoreCase(String ticketNumber);
    List<SupportTicketJpaEntity> findAllByOrderByCreatedAtDesc();
}

