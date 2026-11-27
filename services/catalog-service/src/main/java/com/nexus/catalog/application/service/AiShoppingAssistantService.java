package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;
import com.nexus.catalog.application.dto.ai.AiUserStateDto;
import java.util.UUID;

public interface AiShoppingAssistantService {

    AiShoppingAssistantResponse chat(AiShoppingAssistantRequest request, String clientKey);

    default AiUserStateDto getUserState(UUID userId) {
        return null;
    }

    default AiUserStateDto syncUserState(UUID userId, AiUserStateDto.SyncAiUserStateRequest request) {
        return null;
    }

    default void deleteUserSession(UUID userId, UUID sessionId) {
    }
}
