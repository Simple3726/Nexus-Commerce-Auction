package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

/** Spring Data JPA – chỉ dùng nội bộ trong infrastructure layer. */
public interface UserJpaRepository extends JpaRepository<UserJpaEntity, UUID> {

    boolean existsByEmail(String email);

    Optional<UserJpaEntity> findByEmail(String email);

    boolean existsByPhone(String phone);

    Optional<UserJpaEntity> findByEmailOrPhone(String email, String phone);

    Optional<UserJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM UserJpaEntity u WHERE u.id = :id")
    Optional<UserJpaEntity> findByIdWithLock(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM UserJpaEntity u WHERE u.id = :id AND u.deletedAt IS NULL")
    Optional<UserJpaEntity> findByIdAndDeletedAtIsNullWithLock(@Param("id") UUID id);

    long countByRoleAndActiveTrueAndDeletedAtIsNull(String role);

    Optional<UserJpaEntity> findFirstByRoleAndActiveTrueAndDeletedAtIsNull(String role);

    @Query("SELECT u FROM UserJpaEntity u WHERE u.deletedAt IS NULL AND " +
            "(:keyword IS NULL OR :keyword = '' OR " +
            "LOWER(u.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
            "LOWER(u.email) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
            "LOWER(u.phone) LIKE LOWER(CONCAT('%', :keyword, '%')))")
    Page<UserJpaEntity> searchUsers(@Param("keyword") String keyword, Pageable pageable);
}
