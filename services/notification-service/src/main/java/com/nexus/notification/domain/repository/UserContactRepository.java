package com.nexus.notification.domain.repository;

import com.nexus.notification.domain.model.UserContact;
import java.util.Optional;
import java.util.UUID;

public interface UserContactRepository {
    UserContact save(UserContact contact);
    Optional<UserContact> findByUserId(UUID userId);
}
