package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StoreCategoryGlobalMappingJpaRepository
        extends JpaRepository<StoreCategoryGlobalMappingJpaEntity, UUID> {

    List<StoreCategoryGlobalMappingJpaEntity> findByGlobalCategoryIdAndStatus(
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    );

    List<StoreCategoryGlobalMappingJpaEntity> findByStoreCategoryIdIn(Collection<UUID> storeCategoryIds);

    boolean existsByStoreCategoryIdAndStatus(UUID storeCategoryId, StoreCategoryGlobalMappingStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT mapping FROM StoreCategoryGlobalMappingJpaEntity mapping "
            + "WHERE mapping.storeCategoryId = :storeCategoryId")
    java.util.Optional<StoreCategoryGlobalMappingJpaEntity> findByStoreCategoryIdForUpdate(
            @Param("storeCategoryId") UUID storeCategoryId
    );

    boolean existsByGlobalCategoryId(UUID globalCategoryId);

    java.util.Optional<StoreCategoryGlobalMappingJpaEntity> findByCurrentRequestId(UUID currentRequestId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT mapping FROM StoreCategoryGlobalMappingJpaEntity mapping "
            + "WHERE mapping.currentRequestId = :currentRequestId")
    java.util.Optional<StoreCategoryGlobalMappingJpaEntity> findByCurrentRequestIdForUpdate(
            @Param("currentRequestId") UUID currentRequestId
    );
}
