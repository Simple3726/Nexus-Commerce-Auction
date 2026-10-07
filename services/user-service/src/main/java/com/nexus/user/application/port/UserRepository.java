package com.nexus.user.application.port;

import com.nexus.user.domain.model.User;

import java.util.Optional;
import java.util.UUID;

/**
 * Port (interface) – application layer định nghĩa, infrastructure layer implement.
 * Domain không biết gì về JPA.
 */
public interface UserRepository {

    boolean existsByEmail(String email);

    Optional<User> findById(UUID id);

    Optional<User> findByEmailOrPhone(String identifier);

    User save(User user);
}
