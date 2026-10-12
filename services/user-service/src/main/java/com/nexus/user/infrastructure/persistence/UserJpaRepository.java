package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

/** Spring Data JPA – chỉ dùng nội bộ trong infrastructure layer. */
public interface UserJpaRepository extends JpaRepository<UserJpaEntity, UUID> {

    /** Spring Data tự sinh SQL: SELECT EXISTS(SELECT 1 FROM users WHERE email = ?) */
    boolean existsByEmail(String email);

    /** Spring Data tự sinh SQL: SELECT EXISTS(SELECT 1 FROM users WHERE phone = ?) */
    boolean existsByPhone(String phone);

    /**
     * Tìm theo email HOẶC phone.
     * Spring Data dịch thành: WHERE email = ?1 OR phone = ?2
     * (cả 2 param cùng giá trị identifier được truyền vào từ Adapter).
     */
    Optional<UserJpaEntity> findByEmailOrPhone(String email, String phone);
}
