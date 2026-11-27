package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletTopupPaymentJpaRepository extends JpaRepository<WalletTopupPaymentJpaEntity, UUID> {
    Optional<WalletTopupPaymentJpaEntity> findByTxnRef(String txnRef);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM WalletTopupPaymentJpaEntity p WHERE p.txnRef = :txnRef")
    Optional<WalletTopupPaymentJpaEntity> findByTxnRefForUpdate(@Param("txnRef") String txnRef);
}
