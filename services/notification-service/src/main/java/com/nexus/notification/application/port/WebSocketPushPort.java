package com.nexus.notification.application.port;

import java.util.UUID;

public interface WebSocketPushPort {
    void pushToUser(UUID userId, Object payload);
    void pushBroadcast(String destination, Object payload);
}
