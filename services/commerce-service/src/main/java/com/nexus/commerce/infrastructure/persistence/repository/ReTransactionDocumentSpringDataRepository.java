package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.ReTransactionDocumentJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReTransactionDocumentSpringDataRepository extends JpaRepository<ReTransactionDocumentJpaEntity, String> {

    List<ReTransactionDocumentJpaEntity> findByTransactionIdOrderByUploadedAtAsc(String transactionId);
}

