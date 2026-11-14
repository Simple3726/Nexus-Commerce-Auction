package com.nexus.auction.domain.model;

import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Domain Model đại diện cho câu hỏi và giải đáp trong phòng đấu giá (Auction Inquiry).
 * Độc lập hoàn toàn với Framework/JPA.
 */
public class AuctionInquiry {

    public static final int MAX_QUESTION_LENGTH = 1000;
    public static final int MAX_ANSWER_LENGTH = 2000;

    private final UUID id;
    private final UUID auctionId;
    private final UUID senderId;
    private final String question;
    private String answer;
    private UUID answeredBy;
    private Instant answeredAt;
    private InquiryStatus status;
    private final Instant createdAt;
    private Instant updatedAt;

    public AuctionInquiry(
            UUID id,
            UUID auctionId,
            UUID senderId,
            String question,
            String answer,
            UUID answeredBy,
            Instant answeredAt,
            InquiryStatus status,
            Instant createdAt,
            Instant updatedAt
    ) {
        this.id = Objects.requireNonNull(id, "id is required");
        this.auctionId = Objects.requireNonNull(auctionId, "auctionId is required");
        this.senderId = Objects.requireNonNull(senderId, "senderId is required");
        this.question = validateQuestion(question);
        this.answer = answer != null ? answer.trim() : null;
        this.answeredBy = answeredBy;
        this.answeredAt = answeredAt;
        this.status = status != null ? status : InquiryStatus.PENDING;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.updatedAt = updatedAt != null ? updatedAt : this.createdAt;
    }

    /**
     * Factory khởi tạo Inquiry mới ở trạng thái PENDING.
     */
    public static AuctionInquiry create(
            UUID id,
            UUID auctionId,
            UUID senderId,
            String question,
            Instant now
    ) {
        Instant timestamp = now != null ? now : Instant.now();
        return new AuctionInquiry(
                id != null ? id : UUID.randomUUID(),
                auctionId,
                senderId,
                question,
                null,
                null,
                null,
                InquiryStatus.PENDING,
                timestamp,
                timestamp
        );
    }

    /**
     * Người bán trả lời hoặc đính chính câu trả lời cho Inquiry.
     * Cập nhật đồng bộ answer, answeredBy, answeredAt, status=ANSWERED, updatedAt.
     */
    public void answer(UUID sellerId, String answerText, Instant now) {
        Objects.requireNonNull(sellerId, "sellerId is required");
        String validatedAnswer = validateAnswer(answerText);
        Instant timestamp = now != null ? now : Instant.now();

        this.answer = validatedAnswer;
        this.answeredBy = sellerId;
        this.answeredAt = timestamp;
        this.status = InquiryStatus.ANSWERED;
        this.updatedAt = timestamp;
    }

    private static String validateQuestion(String text) {
        if (text == null || text.isBlank()) {
            throw new BusinessException(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD, "Nội dung câu hỏi không được để trống");
        }
        String trimmed = text.trim();
        if (trimmed.length() > MAX_QUESTION_LENGTH) {
            throw new BusinessException(
                    AuctionErrorCode.INVALID_INQUIRY_PAYLOAD,
                    "Nội dung câu hỏi vượt quá độ dài tối đa cho phép (" + MAX_QUESTION_LENGTH + " ký tự)"
            );
        }
        return trimmed;
    }

    private static String validateAnswer(String text) {
        if (text == null || text.isBlank()) {
            throw new BusinessException(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD, "Nội dung câu trả lời không được để trống");
        }
        String trimmed = text.trim();
        if (trimmed.length() > MAX_ANSWER_LENGTH) {
            throw new BusinessException(
                    AuctionErrorCode.INVALID_INQUIRY_PAYLOAD,
                    "Nội dung câu trả lời vượt quá độ dài tối đa cho phép (" + MAX_ANSWER_LENGTH + " ký tự)"
            );
        }
        return trimmed;
    }

    public UUID getId() { return id; }
    public UUID getAuctionId() { return auctionId; }
    public UUID getSenderId() { return senderId; }
    public String getQuestion() { return question; }
    public String getAnswer() { return answer; }
    public UUID getAnsweredBy() { return answeredBy; }
    public Instant getAnsweredAt() { return answeredAt; }
    public InquiryStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
