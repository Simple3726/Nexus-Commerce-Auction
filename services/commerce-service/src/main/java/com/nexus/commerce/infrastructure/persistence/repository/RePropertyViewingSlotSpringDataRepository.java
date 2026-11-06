package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RePropertyViewingSlotJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RePropertyViewingSlotSpringDataRepository extends JpaRepository<RePropertyViewingSlotJpaEntity, UUID> {

    List<RePropertyViewingSlotJpaEntity> findByPropertyIdAndIsActiveTrueOrderByStartTimeAsc(String propertyId);
}
