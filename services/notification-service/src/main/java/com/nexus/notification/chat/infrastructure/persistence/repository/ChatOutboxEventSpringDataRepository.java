package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatOutboxEventJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatOutboxEventSpringDataRepository extends JpaRepository<ChatOutboxEventJpaEntity, UUID> {

    @Query(value = """
            UPDATE notification_svc.chat_outbox_events
            SET status      = 'PROCESSING',
                claim_owner = :claimOwner,
                lease_until = :leaseUntil
            WHERE event_id = :eventId
              AND (
                  (status = 'PENDING' AND next_retry_at <= :now)
                  OR (status = 'PROCESSING' AND lease_until < :now)
              )
            RETURNING *
            """, nativeQuery = true)
    Optional<ChatOutboxEventJpaEntity> claimSingleForProcessing(
            @Param("eventId") UUID eventId,
            @Param("claimOwner") String claimOwner,
            @Param("now") Instant now,
            @Param("leaseUntil") Instant leaseUntil
    );

    @Query(value = """
            WITH claimable AS (
                SELECT event_id
                FROM notification_svc.chat_outbox_events
                WHERE (status = 'PENDING' AND next_retry_at <= :now)
                   OR (status = 'PROCESSING' AND lease_until < :now)
                ORDER BY next_retry_at ASC, created_at ASC
                LIMIT :batchSize
                FOR UPDATE SKIP LOCKED
            )
            UPDATE notification_svc.chat_outbox_events e
            SET status      = 'PROCESSING',
                claim_owner = :claimOwner,
                lease_until = :leaseUntil
            FROM claimable c
            WHERE e.event_id = c.event_id
            RETURNING e.*
            """, nativeQuery = true)
    List<ChatOutboxEventJpaEntity> claimBatchForProcessing(
            @Param("claimOwner") String claimOwner,
            @Param("now") Instant now,
            @Param("leaseUntil") Instant leaseUntil,
            @Param("batchSize") int batchSize
    );

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            UPDATE notification_svc.chat_outbox_events
            SET status       = 'PUBLISHED',
                published_at = :publishedAt,
                lease_until  = NULL
            WHERE event_id = :eventId
              AND status = 'PROCESSING'
              AND claim_owner = :claimOwner
            """, nativeQuery = true)
    int markPublishedIfOwnerMatches(
            @Param("eventId") UUID eventId,
            @Param("claimOwner") String claimOwner,
            @Param("publishedAt") Instant publishedAt
    );

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            UPDATE notification_svc.chat_outbox_events
            SET status        = CASE WHEN retry_count + 1 >= :maxRetries THEN 'FAILED' ELSE 'PENDING' END,
                retry_count   = retry_count + 1,
                next_retry_at = CAST(:now AS timestamptz) + make_interval(secs => POWER(2, LEAST(retry_count + 1, 6))::int),
                lease_until   = NULL,
                claim_owner   = NULL,
                last_error    = :lastError
            WHERE event_id = :eventId
              AND status = 'PROCESSING'
              AND claim_owner = :claimOwner
            """, nativeQuery = true)
    int releaseLeaseForRetryOrFail(
            @Param("eventId") UUID eventId,
            @Param("claimOwner") String claimOwner,
            @Param("lastError") String lastError,
            @Param("now") Instant now,
            @Param("maxRetries") int maxRetries
    );

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            UPDATE notification_svc.chat_outbox_events
            SET status      = 'FAILED',
                retry_count = retry_count + 1,
                lease_until = NULL,
                claim_owner = NULL,
                last_error  = :lastError
            WHERE event_id = :eventId
              AND status = 'PROCESSING'
              AND claim_owner = :claimOwner
            """, nativeQuery = true)
    int markPermanentFailedIfOwnerMatches(
            @Param("eventId") UUID eventId,
            @Param("claimOwner") String claimOwner,
            @Param("lastError") String lastError
    );

    @Query(value = """
            SELECT status, COUNT(*)
            FROM notification_svc.chat_outbox_events
            GROUP BY status
            """, nativeQuery = true)
    List<Object[]> countGroupedByStatus();
}
