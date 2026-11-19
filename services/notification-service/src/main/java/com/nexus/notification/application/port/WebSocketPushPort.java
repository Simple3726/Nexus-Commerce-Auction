package com.nexus.notification.application.port;

import java.util.UUID;

public interface WebSocketPushPort {
    void pushToUser(UUID userId, Object payload);

    default void pushToUserDestination(UUID userId, String destination, Object payload) {
        pushToUser(userId, payload);
    }

    void pushBroadcast(String destination, Object payload);
}
