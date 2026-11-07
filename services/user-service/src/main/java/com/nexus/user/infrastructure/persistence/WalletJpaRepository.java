package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletJpaRepository extends JpaRepository<WalletJpaEntity, UUID> {
    Optional<WalletJpaEntity> findByUserIdAndType(UUID userId, String type);
    List<WalletJpaEntity> findAllByUserId(UUID userId);
    Optional<WalletJpaEntity> findByStoreId(UUID storeId);
}

