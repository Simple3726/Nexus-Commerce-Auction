package com.nexus.notification.application.port;

import com.nexus.notification.application.dto.InternalEventRequest;

public interface EventIngestionUseCase {
    void ingest(InternalEventRequest request);
}
