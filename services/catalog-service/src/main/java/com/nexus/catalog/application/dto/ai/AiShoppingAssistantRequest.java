package com.nexus.catalog.application.dto.ai;

import com.fasterxml.jackson.annotation.JsonCreator;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Schema(description = "Request payload for conversational AI Shopping Assistant and AI Search")
public record AiShoppingAssistantRequest(
        @Schema(description = "User natural-language message", example = "Tôi muốn mua laptop")
        @NotBlank(message = "message must not be blank")
        @Size(max = 500, message = "message must not exceed 500 characters")
        String message,

        @Schema(description = "Recent conversation turns (max 10)")
        @Size(max = 10, message = "history must not exceed 10 turns")
        List<ConversationTurnDto> history,

        @Schema(description = "Accumulated structured shopping requirements across turns")
        RequirementStateDto requirementState,

        @Schema(
                description = "Explicit user verification and consent that AI chat data is shared with the platform and third-party AI providers",
                example = "true"
        )
        Boolean policyAccepted
) {
    @JsonCreator
    public AiShoppingAssistantRequest {
    }

    public AiShoppingAssistantRequest(
            String message,
            List<ConversationTurnDto> history,
            RequirementStateDto requirementState
    ) {
        this(message, history, requirementState, Boolean.TRUE);
    }

    public record ConversationTurnDto(
            @Schema(description = "Speaker role: user or assistant", example = "user")
            String role,
            @Schema(description = "Message text", example = "Tôi muốn mua laptop")
            String content
    ) {
    }

    public record RequirementStateDto(
            @Schema(description = "Detected product family or type", example = "LAPTOP")
            String productType,
            @Schema(description = "Validated GLOBAL category UUID if matched")
            UUID categoryId,
            @Schema(description = "Matched GLOBAL category display name")
            String categoryName,
            @Schema(description = "Primary search keyword", example = "laptop gaming")
            String keywords,
            @Schema(description = "Intended use cases", example = "[\"GAMING\", \"CODING\"]")
            List<String> useCases,
            @Schema(description = "Minimum budget in VND", example = "15000000")
            BigDecimal minPrice,
            @Schema(description = "Maximum budget in VND", example = "25000000")
            BigDecimal maxPrice,
            @Schema(description = "Product condition: NEW, LIKE_NEW, USED", example = "NEW")
            String condition,
            @Schema(description = "Preferred brand", example = "ASUS")
            String brand,
            @Schema(description = "Whether user specifically wants auction listings")
            Boolean isAuction,
            @Schema(description = "Qualitative performance preference: STANDARD, HIGH, PREMIUM")
            String performanceLevel,
            @Schema(description = "Specific attribute/feature refinements", example = "[\"DISPLAY_QUALITY\", \"PORTABLE\"]")
            List<String> featurePreferences
    ) {
        @JsonCreator
        public RequirementStateDto {
            featurePreferences = featurePreferences != null ? List.copyOf(featurePreferences) : List.of();
        }

        public RequirementStateDto(
                String productType,
                UUID categoryId,
                String categoryName,
                String keywords,
                List<String> useCases,
                BigDecimal minPrice,
                BigDecimal maxPrice,
                String condition,
                String brand,
                Boolean isAuction,
                String performanceLevel
        ) {
            this(
                    productType,
                    categoryId,
                    categoryName,
                    keywords,
                    useCases,
                    minPrice,
                    maxPrice,
                    condition,
                    brand,
                    isAuction,
                    performanceLevel,
                    List.of()
            );
        }
    }
}
