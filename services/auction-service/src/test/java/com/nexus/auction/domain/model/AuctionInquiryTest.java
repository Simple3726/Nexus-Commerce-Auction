package com.nexus.auction.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AuctionInquiryTest {

    private final UUID inquiryId = UUID.randomUUID();
    private final UUID auctionId = UUID.randomUUID();
    private final UUID senderId = UUID.randomUUID();
    private final UUID sellerId = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-11-13T10:00:00Z");

    @Test
    @DisplayName("Tạo Inquiry hợp lệ -> trạng thái PENDING, answer null, question được trim")
    void create_valid_success() {
        AuctionInquiry inquiry = AuctionInquiry.create(
                inquiryId,
                auctionId,
                senderId,
                "   Đồng hồ có đầy đủ hộp sổ thẻ không?   ",
                now
        );

        assertThat(inquiry.getId()).isEqualTo(inquiryId);
        assertThat(inquiry.getAuctionId()).isEqualTo(auctionId);
        assertThat(inquiry.getSenderId()).isEqualTo(senderId);
        assertThat(inquiry.getQuestion()).isEqualTo("Đồng hồ có đầy đủ hộp sổ thẻ không?");
        assertThat(inquiry.getStatus()).isEqualTo(InquiryStatus.PENDING);
        assertThat(inquiry.getAnswer()).isNull();
        assertThat(inquiry.getAnsweredBy()).isNull();
        assertThat(inquiry.getAnsweredAt()).isNull();
        assertThat(inquiry.getCreatedAt()).isEqualTo(now);
        assertThat(inquiry.getUpdatedAt()).isEqualTo(now);
    }

    @Test
    @DisplayName("Tạo Inquiry với câu hỏi rỗng hoặc chỉ có khoảng trắng -> ném BusinessException INVALID_INQUIRY_PAYLOAD")
    void create_blankQuestion_throwsException() {
        assertThatThrownBy(() -> AuctionInquiry.create(inquiryId, auctionId, senderId, "   ", now))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD);
                });
    }

    @Test
    @DisplayName("Tạo Inquiry với câu hỏi vượt quá 1000 ký tự -> ném BusinessException INVALID_INQUIRY_PAYLOAD")
    void create_oversizedQuestion_throwsException() {
        String longQuestion = "A".repeat(1001);
        assertThatThrownBy(() -> AuctionInquiry.create(inquiryId, auctionId, senderId, longQuestion, now))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD);
                });
    }

    @Test
    @DisplayName("Người bán trả lời câu hỏi hợp lệ -> trạng thái ANSWERED, cập nhật đầy đủ answeredBy, answeredAt, answer")
    void answer_valid_success() {
        AuctionInquiry inquiry = AuctionInquiry.create(
                inquiryId,
                auctionId,
                senderId,
                "Đồng hồ nguyên bản bao nhiêu %?",
                now
        );

        Instant answerTime = now.plusSeconds(300);
        inquiry.answer(sellerId, "   Cam kết nguyên bản 100% kèm giấy kiểm định quốc tế.   ", answerTime);

        assertThat(inquiry.getStatus()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(inquiry.getAnswer()).isEqualTo("Cam kết nguyên bản 100% kèm giấy kiểm định quốc tế.");
        assertThat(inquiry.getAnsweredBy()).isEqualTo(sellerId);
        assertThat(inquiry.getAnsweredAt()).isEqualTo(answerTime);
        assertThat(inquiry.getUpdatedAt()).isEqualTo(answerTime);
    }

    @Test
    @DisplayName("Trả lời với nội dung rỗng -> ném BusinessException INVALID_INQUIRY_PAYLOAD")
    void answer_blankAnswer_throwsException() {
        AuctionInquiry inquiry = AuctionInquiry.create(
                inquiryId,
                auctionId,
                senderId,
                "Có bảo hành không?",
                now
        );

        assertThatThrownBy(() -> inquiry.answer(sellerId, "  \t \n ", now.plusSeconds(10)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD);
                });
    }

    @Test
    @DisplayName("Trả lời vượt quá 2000 ký tự -> ném BusinessException INVALID_INQUIRY_PAYLOAD")
    void answer_oversizedAnswer_throwsException() {
        AuctionInquiry inquiry = AuctionInquiry.create(
                inquiryId,
                auctionId,
                senderId,
                "Có bảo hành không?",
                now
        );

        String longAnswer = "X".repeat(2001);
        assertThatThrownBy(() -> inquiry.answer(sellerId, longAnswer, now.plusSeconds(10)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(AuctionErrorCode.INVALID_INQUIRY_PAYLOAD);
                });
    }

    @Test
    @DisplayName("Người bán đính chính lại câu trả lời -> cập nhật answer và updatedAt")
    void answer_amend_success() {
        AuctionInquiry inquiry = AuctionInquiry.create(
                inquiryId,
                auctionId,
                senderId,
                "Có phụ kiện gì kèm theo?",
                now
        );

        inquiry.answer(sellerId, "Hộp và sổ.", now.plusSeconds(60));
        assertThat(inquiry.getAnswer()).isEqualTo("Hộp và sổ.");

        Instant amendTime = now.plusSeconds(120);
        inquiry.answer(sellerId, "Bao gồm full box, sổ hướng dẫn và thẻ bảo hành quốc tế.", amendTime);

        assertThat(inquiry.getStatus()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(inquiry.getAnswer()).isEqualTo("Bao gồm full box, sổ hướng dẫn và thẻ bảo hành quốc tế.");
        assertThat(inquiry.getUpdatedAt()).isEqualTo(amendTime);
    }
}
