package com.nexus.notification.chat.application.dto.response;

import java.util.List;

public record ConversationPageResponse(
        List<ConversationSummaryResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext
) {
}
