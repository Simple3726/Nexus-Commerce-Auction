package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CategoryAttributeJpaRepository extends JpaRepository<CategoryAttributeJpaEntity, UUID> {

    List<CategoryAttributeJpaEntity> findByCategoryIdIn(Collection<UUID> categoryIds);

    Optional<CategoryAttributeJpaEntity> findByCategoryIdAndCodeIgnoreCase(UUID categoryId, String code);
}
