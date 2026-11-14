package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CategoryMappingRequestJpaRepository
        extends JpaRepository<CategoryMappingRequestJpaEntity, UUID> {

    Optional<CategoryMappingRequestJpaEntity> findByStoreCategoryIdAndStatus(
            UUID storeCategoryId,
            StoreCategoryGlobalMappingStatus status
    );

    List<CategoryMappingRequestJpaEntity> findByStoreCategoryIdOrderByRequestedAtDesc(UUID storeCategoryId);

    List<CategoryMappingRequestJpaEntity> findByStoreCategoryId(UUID storeCategoryId);

    boolean existsByStoreCategoryIdAndStatus(UUID storeCategoryId, StoreCategoryGlobalMappingStatus status);

    boolean existsByGlobalCategoryId(UUID globalCategoryId);

    boolean existsByStoreCategoryId(UUID storeCategoryId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM CategoryMappingRequestJpaEntity r WHERE r.id = :id")
    Optional<CategoryMappingRequestJpaEntity> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM CategoryMappingRequestJpaEntity r WHERE r.storeCategoryId = :storeCategoryId AND r.status = :status")
    Optional<CategoryMappingRequestJpaEntity> findByStoreCategoryIdAndStatusForUpdate(
            @Param("storeCategoryId") UUID storeCategoryId,
            @Param("status") StoreCategoryGlobalMappingStatus status
    );

    org.springframework.data.domain.Page<CategoryMappingRequestJpaEntity> findAllByOrderByRequestedAtDescIdDesc(
            org.springframework.data.domain.Pageable pageable
    );

    org.springframework.data.domain.Page<CategoryMappingRequestJpaEntity> findByStatusOrderByRequestedAtDescIdDesc(
            StoreCategoryGlobalMappingStatus status,
            org.springframework.data.domain.Pageable pageable
    );
}
