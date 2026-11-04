package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserPaymentMethodJpaRepository extends JpaRepository<UserPaymentMethodJpaEntity, UUID> {

    List<UserPaymentMethodJpaEntity> findByUserIdOrderByIsDefaultDescCreatedAtDesc(UUID userId);

    Optional<UserPaymentMethodJpaEntity> findByIdAndUserId(UUID id, UUID userId);

    Optional<UserPaymentMethodJpaEntity> findFirstByUserIdOrderByCreatedAtDesc(UUID userId);

    long countByUserId(UUID userId);

    boolean existsByUserIdAndBankCodeIgnoreCaseAndAccountNumber(UUID userId, String bankCode, String accountNumber);

    boolean existsByUserIdAndBankCodeIgnoreCaseAndAccountNumberAndIdNot(UUID userId, String bankCode, String accountNumber, UUID id);

    @Modifying
    @Query("UPDATE UserPaymentMethodJpaEntity p SET p.isDefault = false, p.updatedAt = CURRENT_TIMESTAMP WHERE p.userId = :userId AND p.isDefault = true")
    int clearDefaultForUser(@Param("userId") UUID userId);
}

