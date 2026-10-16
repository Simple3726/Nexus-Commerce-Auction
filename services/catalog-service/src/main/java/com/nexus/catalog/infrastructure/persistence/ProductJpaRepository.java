package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.ProductStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProductJpaRepository extends JpaRepository<ProductJpaEntity, UUID>,
                                              JpaSpecificationExecutor<ProductJpaEntity>,
                                              ProductSearchCustomRepository {

    @Query("SELECT p FROM ProductJpaEntity p " +
           "JOIN CategoryJpaEntity c ON p.categoryId = c.id " +
           "WHERE p.status = com.nexus.catalog.domain.model.ProductStatus.ACTIVE " +
           "AND p.deletedAt IS NULL " +
           "AND c.status = 'ACTIVE' " +
           "AND c.deletedAt IS NULL")
    Page<ProductJpaEntity> findActivePublicProducts(Pageable pageable);

    Page<ProductJpaEntity> findByDeletedAtIsNull(Pageable pageable);

    Optional<ProductJpaEntity> findByIdAndDeletedAtIsNull(UUID id);
}
