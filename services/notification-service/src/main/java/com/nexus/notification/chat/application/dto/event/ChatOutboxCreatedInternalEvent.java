package com.nexus.notification.chat.application.dto.event;

import java.util.UUID;

/**
 * Internal Spring application event emitted inside DB transactions after inserting
 * a PENDING chat_outbox_events row; handled strictly AFTER_COMMIT by fast-path dispatcher.
 */
public record ChatOutboxCreatedInternalEvent(UUID eventId) {
}
