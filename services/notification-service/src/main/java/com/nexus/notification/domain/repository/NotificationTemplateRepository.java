package com.nexus.notification.domain.repository;

import java.util.Optional;

public interface NotificationTemplateRepository {
    Optional<String> findBodyFormat(String type, String channel, String locale);
    Optional<String> findSubject(String type, String channel, String locale);
}
