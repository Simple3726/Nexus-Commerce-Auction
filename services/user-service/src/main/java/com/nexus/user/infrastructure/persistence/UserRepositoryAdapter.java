package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Adapter – implement port UserRepository bằng JPA.
 * Application layer chỉ biết port, không biết class này.
 */
@Repository
@RequiredArgsConstructor
public class UserRepositoryAdapter implements UserRepository {

    private final UserJpaRepository jpaRepository;

    @Override
    public boolean existsByEmail(String email) {
        // TODO
        return false;
    }

    @Override
    public Optional<User> findById(UUID id) {
        // TODO
        return Optional.empty();
    }

    @Override
    public Optional<User> findByEmailOrPhone(String identifier) {
        // TODO
        return Optional.empty();
    }

    @Override
    public User save(User user) {
        // TODO
        return null;
    }
}
