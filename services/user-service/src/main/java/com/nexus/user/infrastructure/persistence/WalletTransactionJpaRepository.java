package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletTransactionJpaRepository extends JpaRepository<WalletTransactionJpaEntity, UUID> {
    Page<WalletTransactionJpaEntity> findByWalletIdOrderByCreatedAtDesc(UUID walletId, Pageable pageable);
    Optional<WalletTransactionJpaEntity> findByReferenceId(String referenceId);
    Optional<WalletTransactionJpaEntity> findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
            UUID walletId, String referenceId, String referenceType);
}

