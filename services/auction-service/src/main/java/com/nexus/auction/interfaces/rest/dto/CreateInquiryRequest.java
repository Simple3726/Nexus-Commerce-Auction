package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateInquiryRequest(
        @NotBlank(message = "Nội dung câu hỏi không được để trống")
        @Size(max = 1000, message = "Nội dung câu hỏi tối đa 1000 ký tự")
        @JsonAlias({"message", "question", "content"})
        String message
) {
    public CreateInquiryRequest {
        if (message != null) {
            message = message.trim();
        }
    }
}
