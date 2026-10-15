package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.CategoryScope;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CategoryJpaRepository extends JpaRepository<CategoryJpaEntity, UUID> {
    Optional<CategoryJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId IS NULL
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
              AND UPPER(c.status) = 'ACTIVE'
              AND c.deletedAt IS NULL
            """)
    Page<CategoryJpaEntity> findPublicRootsInContext(
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId,
            Pageable pageable
    );

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId = :parentId
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
              AND UPPER(c.status) = 'ACTIVE'
              AND c.deletedAt IS NULL
            """)
    Page<CategoryJpaEntity> findPublicChildrenInContext(
            @Param("parentId") UUID parentId,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId,
            Pageable pageable
    );

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.id = :id
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
            """)
    Optional<CategoryJpaEntity> findByIdInContext(
            @Param("id") UUID id,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId
    );

    @Query("""
            SELECT c FROM CategoryJpaEntity c
            WHERE c.parentId IN :parentIds
              AND c.scope = :scope
              AND ((:sellerId IS NULL AND c.sellerId IS NULL) OR c.sellerId = :sellerId)
            """)
    List<CategoryJpaEntity> findByParentIdInContext(
            @Param("parentIds") Collection<UUID> parentIds,
            @Param("scope") CategoryScope scope,
            @Param("sellerId") UUID sellerId
    );
}
