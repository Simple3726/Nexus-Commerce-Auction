package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SupportTicketJpaRepository extends JpaRepository<SupportTicketJpaEntity, UUID> {

    Optional<SupportTicketJpaEntity> findByTicketNumberIgnoreCase(String ticketNumber);

    List<SupportTicketJpaEntity> findAllByOrderByCreatedAtDesc();

    List<SupportTicketJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("""
            SELECT t FROM SupportTicketJpaEntity t
            WHERE t.userId = :userId
               OR (:email IS NOT NULL AND LOWER(t.userEmail) = LOWER(:email))
            ORDER BY t.createdAt DESC
            """)
    List<SupportTicketJpaEntity> findByUserIdOrEmailOrderByCreatedAtDesc(
            @Param("userId") UUID userId,
            @Param("email") String email
    );
}
