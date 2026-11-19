package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.JobApplicationStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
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
public interface JobApplicationJpaRepository extends JpaRepository<JobApplicationJpaEntity, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT j FROM JobApplicationJpaEntity j WHERE j.id = :id")
    Optional<JobApplicationJpaEntity> findByIdForUpdate(@Param("id") UUID id);

    boolean existsByProductIdAndApplicantIdAndStatusIn(
            UUID productId,
            UUID applicantId,
            Collection<JobApplicationStatus> statuses
    );

    @Query("""
            SELECT COUNT(j) > 0
            FROM JobApplicationJpaEntity j
            JOIN ProductJpaEntity p ON p.id = j.productId
            WHERE j.cvFileId = :cvFileId
              AND p.sellerId = :sellerId
              AND p.deletedAt IS NULL
            """)
    boolean existsByCvFileIdAndProductSellerId(
            @Param("cvFileId") UUID cvFileId,
            @Param("sellerId") UUID sellerId
    );

    Page<JobApplicationJpaEntity> findByApplicantId(UUID applicantId, Pageable pageable);

    Page<JobApplicationJpaEntity> findByApplicantIdAndStatus(
            UUID applicantId,
            JobApplicationStatus status,
            Pageable pageable
    );

    Page<JobApplicationJpaEntity> findByApplicantIdAndProductId(
            UUID applicantId,
            UUID productId,
            Pageable pageable
    );

    Page<JobApplicationJpaEntity> findByApplicantIdAndProductIdAndStatus(
            UUID applicantId,
            UUID productId,
            JobApplicationStatus status,
            Pageable pageable
    );

    default Page<JobApplicationJpaEntity> findApplicantApplications(
            UUID applicantId,
            UUID productId,
            JobApplicationStatus status,
            Pageable pageable
    ) {
        if (productId != null && status != null) {
            return findByApplicantIdAndProductIdAndStatus(applicantId, productId, status, pageable);
        }
        if (productId != null) {
            return findByApplicantIdAndProductId(applicantId, productId, pageable);
        }
        if (status != null) {
            return findByApplicantIdAndStatus(applicantId, status, pageable);
        }
        return findByApplicantId(applicantId, pageable);
    }

    Page<JobApplicationJpaEntity> findByProductId(UUID productId, Pageable pageable);

    Page<JobApplicationJpaEntity> findByProductIdAndStatus(
            UUID productId,
            JobApplicationStatus status,
            Pageable pageable
    );

    default Page<JobApplicationJpaEntity> findProductApplications(
            UUID productId,
            JobApplicationStatus status,
            Pageable pageable
    ) {
        if (status != null) {
            return findByProductIdAndStatus(productId, status, pageable);
        }
        return findByProductId(productId, pageable);
    }
}
