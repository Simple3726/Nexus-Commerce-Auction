package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface PrivateConciergeRequestJpaRepository extends JpaRepository<PrivateConciergeRequestJpaEntity, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM PrivateConciergeRequestJpaEntity r WHERE r.id = :id")
    Optional<PrivateConciergeRequestJpaEntity> findByIdForUpdate(@Param("id") UUID id);

    boolean existsByInquiryCode(String inquiryCode);

    Page<PrivateConciergeRequestJpaEntity> findByRequesterId(UUID requesterId, Pageable pageable);

    Page<PrivateConciergeRequestJpaEntity> findByRequesterIdAndStatus(
            UUID requesterId,
            ConciergeRequestStatus status,
            Pageable pageable
    );

    Page<PrivateConciergeRequestJpaEntity> findByRequesterIdAndProductId(
            UUID requesterId,
            UUID productId,
            Pageable pageable
    );

    Page<PrivateConciergeRequestJpaEntity> findByRequesterIdAndProductIdAndStatus(
            UUID requesterId,
            UUID productId,
            ConciergeRequestStatus status,
            Pageable pageable
    );

    default Page<PrivateConciergeRequestJpaEntity> findRequesterRequests(
            UUID requesterId,
            UUID productId,
            ConciergeRequestStatus status,
            Pageable pageable
    ) {
        if (productId != null && status != null) {
            return findByRequesterIdAndProductIdAndStatus(requesterId, productId, status, pageable);
        }
        if (productId != null) {
            return findByRequesterIdAndProductId(requesterId, productId, pageable);
        }
        if (status != null) {
            return findByRequesterIdAndStatus(requesterId, status, pageable);
        }
        return findByRequesterId(requesterId, pageable);
    }

    Page<PrivateConciergeRequestJpaEntity> findByProductId(UUID productId, Pageable pageable);

    Page<PrivateConciergeRequestJpaEntity> findByProductIdAndStatus(
            UUID productId,
            ConciergeRequestStatus status,
            Pageable pageable
    );

    default Page<PrivateConciergeRequestJpaEntity> findProductRequests(
            UUID productId,
            ConciergeRequestStatus status,
            Pageable pageable
    ) {
        if (status != null) {
            return findByProductIdAndStatus(productId, status, pageable);
        }
        return findByProductId(productId, pageable);
    }
}
