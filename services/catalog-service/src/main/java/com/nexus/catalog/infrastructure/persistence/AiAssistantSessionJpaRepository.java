package com.nexus.catalog.infrastructure.persistence;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AiAssistantSessionJpaRepository extends JpaRepository<AiAssistantSessionJpaEntity, UUID> {

    List<AiAssistantSessionJpaEntity> findTop15ByUserIdOrderByUpdatedAtDesc(UUID userId);

    Optional<AiAssistantSessionJpaEntity> findByIdAndUserId(UUID id, UUID userId);

    void deleteByIdAndUserId(UUID id, UUID userId);
}
