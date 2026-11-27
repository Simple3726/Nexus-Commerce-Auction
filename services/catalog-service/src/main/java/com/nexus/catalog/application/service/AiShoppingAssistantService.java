package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;

public interface AiShoppingAssistantService {

    /**
     * Processes a user turn in the AI Shopping Assistant:
     * - Detects ambiguity / missing critical requirements (useCase, budget) and returns ASK_CLARIFICATION
     * - Or updates RequirementState, validates SearchProductQuery, executes SearchService against PostgreSQL,
     *   and returns clickable suggestedQueries + actual products + relatedProducts.
     */
    AiShoppingAssistantResponse chat(AiShoppingAssistantRequest request, String clientKey);
}
