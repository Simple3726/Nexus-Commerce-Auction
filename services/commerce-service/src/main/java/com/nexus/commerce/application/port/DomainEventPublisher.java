package com.nexus.commerce.application.port;

public interface DomainEventPublisher {
    void publish(String aggregateType, String aggregateId, String eventType, Object payload);
}
