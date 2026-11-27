package com.nexus.catalog.application.dto.ai;

import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest.RequirementStateDto;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Schema(description = "Structured response from AI Shopping Assistant grounded in Catalog SearchService")
public record AiShoppingAssistantResponse(
        @Schema(description = "Decision state: ASK_CLARIFICATION, SEARCH, or SEARCH_WITH_RANKING", example = "ASK_CLARIFICATION")
        String action,

        @Schema(description = "Assistant conversational response in Vietnamese")
        String reply,

        @Schema(description = "Quick-reply chips for clarification or follow-up refinement")
        List<String> clarificationOptions,

        @Schema(description = "Updated requirement state after interpreting the user message")
        RequirementStateDto requirementState,

        @Schema(description = "Validated search parameters ready to execute on /api/v1/search")
        ValidatedSearchQueryDto searchQuery,

        @Schema(description = "Clickable search suggestions that push directly to the top search bar")
        List<SuggestedSearchItemDto> suggestedQueries,

        @Schema(description = "Authoritative products from PostgreSQL matching the current requirements")
        List<ProductCardResponse> products,

        @Schema(description = "Authoritative similar/compatible products related to the top matches")
        List<ProductCardResponse> relatedProducts,

        @Schema(description = "Execution engine used: GEMINI or FALLBACK_RULE_ENGINE")
        String aiProvider
) {
    public record ValidatedSearchQueryDto(
            String q,
            UUID categoryId,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String brand,
            Boolean isAuction,
            String sort
    ) {
    }

    public record SuggestedSearchItemDto(
            @Schema(description = "Display title shown in the AI assistant suggestion list")
            String label,
            @Schema(description = "Exact search query pushed into the top search bar when clicked")
            String query,
            @Schema(description = "Optional category UUID filter")
            UUID categoryId,
            @Schema(description = "Optional minimum price filter in VND")
            BigDecimal minPrice,
            @Schema(description = "Optional maximum price filter in VND")
            BigDecimal maxPrice,
            @Schema(description = "Optional condition filter: NEW, LIKE_NEW, USED")
            String condition,
            @Schema(description = "Optional short badge text, e.g. 'Dưới 25 triệu' or 'Gaming'")
            String badge
    ) {
    }
}
