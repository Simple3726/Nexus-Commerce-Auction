package com.nexus.notification.chat.application.port.out;

import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent;
import com.nexus.notification.chat.application.dto.event.ChatReadReceiptWsEvent;
import java.util.UUID;

/**
 * Outbound realtime delivery port abstracting STOMP user-queue dispatch.
 * Implementations MUST propagate broker delivery failures so outbox retry/lease recovery fires.
 */
public interface ChatRealtimePushPort {

    void pushChatMessage(UUID recipientUserId, ChatMessageWsEvent event);

    void pushReadReceipt(UUID recipientUserId, ChatReadReceiptWsEvent event);
}
