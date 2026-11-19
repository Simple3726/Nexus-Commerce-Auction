package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.CvFileStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface JobApplicationCvFileJpaRepository extends JpaRepository<JobApplicationCvFileJpaEntity, UUID> {

    Optional<JobApplicationCvFileJpaEntity> findByIdAndApplicantId(UUID id, UUID applicantId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE JobApplicationCvFileJpaEntity f
               SET f.status = :attachedStatus,
                   f.updatedAt = :now
             WHERE f.id = :cvFileId
               AND f.applicantId = :applicantId
               AND f.status = :expectedStatus
            """)
    int markAttachedIfUploaded(
            @Param("cvFileId") UUID cvFileId,
            @Param("applicantId") UUID applicantId,
            @Param("expectedStatus") CvFileStatus expectedStatus,
            @Param("attachedStatus") CvFileStatus attachedStatus,
            @Param("now") Instant now
    );

    default int markAttachedIfUploaded(UUID cvFileId, UUID applicantId) {
        return markAttachedIfUploaded(
                cvFileId,
                applicantId,
                CvFileStatus.UPLOADED,
                CvFileStatus.ATTACHED,
                Instant.now()
        );
    }

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE JobApplicationCvFileJpaEntity f
               SET f.status = :deletedStatus,
                   f.updatedAt = :now
             WHERE f.id = :cvFileId
               AND f.status = :expectedStatus
            """)
    int markDeletedIfUnattached(
            @Param("cvFileId") UUID cvFileId,
            @Param("expectedStatus") CvFileStatus expectedStatus,
            @Param("deletedStatus") CvFileStatus deletedStatus,
            @Param("now") Instant now
    );

    default int markDeletedIfUnattached(UUID cvFileId) {
        return markDeletedIfUnattached(
                cvFileId,
                CvFileStatus.UPLOADED,
                CvFileStatus.DELETED,
                Instant.now()
        );
    }

    List<JobApplicationCvFileJpaEntity> findByStatusAndCreatedAtBefore(CvFileStatus status, Instant cutoff);
}
