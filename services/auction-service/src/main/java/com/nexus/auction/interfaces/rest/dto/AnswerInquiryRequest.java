package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AnswerInquiryRequest(
        @NotBlank(message = "Nội dung câu trả lời không được để trống")
        @Size(max = 2000, message = "Nội dung câu trả lời tối đa 2000 ký tự")
        @JsonAlias({"answer", "reply", "content", "response"})
        String answer
) {
    public AnswerInquiryRequest {
        if (answer != null) {
            answer = answer.trim();
        }
    }
}
