package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.InquiryStatus;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuctionInquiryResponse(
        UUID id,
        UUID auctionId,
        String question,
        String answer,
        InquiryStatus status,
        String maskedSender,
        Instant answeredAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static AuctionInquiryResponse fromDomain(AuctionInquiry inquiry) {
        if (inquiry == null) {
            return null;
        }
        String masked = Bid.maskBidder(inquiry.getSenderId(), null);
        return new AuctionInquiryResponse(
                inquiry.getId(),
                inquiry.getAuctionId(),
                inquiry.getQuestion(),
                inquiry.getAnswer(),
                inquiry.getStatus(),
                masked,
                inquiry.getAnsweredAt(),
                inquiry.getCreatedAt(),
                inquiry.getUpdatedAt()
        );
    }

    @JsonProperty("message")
    public String message() {
        return question;
    }

    @JsonProperty("masked_sender_name")
    public String maskedSenderName() {
        return maskedSender;
    }
}
