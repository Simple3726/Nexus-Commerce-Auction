package com.nexus.notification.application.port;

import com.nexus.notification.domain.model.UserContact;
import java.util.Optional;
import java.util.UUID;

/**
 * Resolves user email/name from user-service when notification_svc.user_contact does not yet have a record
 * (for example seeded accounts or users registered prior to notification-service deployment).
 */
public interface UserContactLookupPort {

    Optional<UserContact> lookup(UUID userId);
}
