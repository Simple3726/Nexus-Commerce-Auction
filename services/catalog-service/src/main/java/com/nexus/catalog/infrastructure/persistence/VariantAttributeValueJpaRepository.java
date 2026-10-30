package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface VariantAttributeValueJpaRepository extends JpaRepository<VariantAttributeValueJpaEntity, UUID> {

    List<VariantAttributeValueJpaEntity> findByVariantIdIn(Collection<UUID> variantIds);

    List<VariantAttributeValueJpaEntity> findByVariantId(UUID variantId);

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query("DELETE FROM VariantAttributeValueJpaEntity v WHERE v.variantId = :variantId")
    void deleteByVariantId(@Param("variantId") UUID variantId);
}

