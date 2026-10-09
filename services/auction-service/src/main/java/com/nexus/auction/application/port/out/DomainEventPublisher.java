package com.nexus.auction.application.port.out;

public interface DomainEventPublisher {
    void publish(String aggregateType, String aggregateId, String eventType, Object payload);
}
