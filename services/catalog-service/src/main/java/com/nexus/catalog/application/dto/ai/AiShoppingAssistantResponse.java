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

        @Schema(description = "Specific detailed product models recommended by AI based on user criteria (with specs, estimated price, and match reason)")
        List<DetailedRecommendationDto> detailedRecommendations,

        @Schema(description = "Authoritative products from PostgreSQL strictly matching the product domain and requirements")
        List<ProductCardResponse> products,

        @Schema(description = "Authoritative similar/compatible products related to the top matches")
        List<ProductCardResponse> relatedProducts,

        @Schema(description = "Execution engine used: GEMINI or FALLBACK_RULE_ENGINE")
        String aiProvider
) {
    public AiShoppingAssistantResponse(
            String action,
            String reply,
            List<String> clarificationOptions,
            RequirementStateDto requirementState,
            ValidatedSearchQueryDto searchQuery,
            List<SuggestedSearchItemDto> suggestedQueries,
            List<ProductCardResponse> products,
            List<ProductCardResponse> relatedProducts,
            String aiProvider
    ) {
        this(
                action,
                reply,
                clarificationOptions,
                requirementState,
                searchQuery,
                suggestedQueries,
                List.of(),
                products,
                relatedProducts,
                aiProvider
        );
    }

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

    public record DetailedRecommendationDto(
            @Schema(description = "Specific product model name, e.g. 'ASUS Vivobook 15 X1504ZA'")
            String modelName,
            @Schema(description = "Search query pushed onto the top search bar when clicked, e.g. 'ASUS Vivobook 15'")
            String searchKeyword,
            @Schema(description = "Key technical specs or highlights tailored to user criteria")
            String keySpecs,
            @Schema(description = "Why this specific model matches the user's stated needs and budget")
            String matchReason,
            @Schema(description = "Estimated or actual price display in VND")
            String estimatedPrice,
            @Schema(description = "Short recommendation tag, e.g. 'Đáng mua nhất dưới 15tr'")
            String badge,
            @Schema(description = "Optional category UUID")
            UUID categoryId,
            @Schema(description = "Optional min price filter")
            BigDecimal minPrice,
            @Schema(description = "Optional max price filter")
            BigDecimal maxPrice,
            @Schema(description = "If this model matches an existing product on the marketplace, its product UUID")
            UUID matchedProductId
    ) {
    }
}
