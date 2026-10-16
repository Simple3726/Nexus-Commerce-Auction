package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CategoryJpaRepository extends JpaRepository<CategoryJpaEntity, UUID> {
    Optional<CategoryJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    List<CategoryJpaEntity> findByParentIdAndStatusAndDeletedAtIsNull(UUID parentId, String status);

    List<CategoryJpaEntity> findByParentIdInAndStatusAndDeletedAtIsNull(Collection<UUID> parentIds, String status);
}
