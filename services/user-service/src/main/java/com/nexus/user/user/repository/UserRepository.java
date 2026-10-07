package com.nexus.user.user.repository;

import com.nexus.user.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {

    // TODO: add query methods
}
