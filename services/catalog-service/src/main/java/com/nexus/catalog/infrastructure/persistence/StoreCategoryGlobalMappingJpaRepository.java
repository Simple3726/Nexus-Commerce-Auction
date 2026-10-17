package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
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
}
