package com.nexus.notification.chat.application.dto.response;

import java.util.List;

public record MessageCursorPageResponse(
        List<ChatMessageResponse> items,
        String nextCursor,
        boolean hasMore,
        int size
) {
}
