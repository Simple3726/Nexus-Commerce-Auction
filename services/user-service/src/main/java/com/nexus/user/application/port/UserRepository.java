package com.nexus.user.application.port;

import com.nexus.user.domain.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Port (interface) – application layer định nghĩa, infrastructure layer implement.
 */
public interface UserRepository {

    boolean existsByEmail(String email);

    Optional<User> findByEmail(String email);

    boolean existsByPhone(String phone);

    Optional<User> findById(UUID id);

    Optional<User> findByIdNotDeleted(UUID id);

    Optional<User> findByIdWithLock(UUID id);

    Optional<User> findByIdNotDeletedWithLock(UUID id);

    Optional<User> findByEmailOrPhone(String identifier);

    User save(User user);

    Page<User> searchUsers(String keyword, Pageable pageable);

    long countActiveAdmins();

    Optional<User> findFirstActiveAdmin();

    default List<User> findAllByIds(Collection<UUID> ids) {
        return List.of();
    }
}
