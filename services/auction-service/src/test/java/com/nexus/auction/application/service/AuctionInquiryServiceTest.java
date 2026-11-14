package com.nexus.auction.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.auction.application.dto.AuctionInquiryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.out.AuctionInquiryRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

@ExtendWith(MockitoExtension.class)
class AuctionInquiryServiceTest {

    @Mock
    private AuctionInquiryRepository inquiryRepository;

    @Mock
    private AuctionRepository auctionRepository;

    private Clock clock;
    private AuctionInquiryService service;

    private final Instant now = Instant.parse("2026-11-13T10:00:00Z");
    private final UUID auctionId = UUID.randomUUID();
    private final UUID sellerId = UUID.randomUUID();
    private final UUID buyerId = UUID.randomUUID();
    private final UUID allowedBidderId = UUID.randomUUID();
    private final UUID outsiderId = UUID.randomUUID();
    private final UUID inquiryId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        clock = Clock.fixed(now, ZoneId.of("UTC"));
        service = new AuctionInquiryService(inquiryRepository, auctionRepository, clock);
    }

    private Auction buildAuction(
            UUID id,
            UUID seller,
            AuctionStatus status,
            VisibilityType visibility,
            Set<UUID> allowedBidders,
            Instant startTime,
            Instant endTime
    ) {
        return new Auction(
                id,
                id,
                id,
                seller,
                "Đồng hồ Patek Philippe",
                "https://image.url",
                new BigDecimal("50000000"),
                new BigDecimal("1000000"),
                visibility,
                new BigDecimal("50000000"),
                null,
                0,
                startTime,
                endTime,
                endTime,
                0,
                2,
                status,
                null, null, null, null,
                null, null, null, null, null,
                "RES-12345",
                0,
                startTime,
                startTime,
                allowedBidders
        );
    }

    // =========================================================================
    // 1. CREATE INQUIRY TESTS
    // =========================================================================

    @Test
    @DisplayName("Tạo Inquiry thành công: phiên ACTIVE, người mua hợp lệ -> lưu PENDING và trả về masked sender")
    void createInquiry_success_activeAuction() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        when(inquiryRepository.save(any(AuctionInquiry.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionInquiryResponse response = service.createInquiry(
                auctionId,
                buyerId,
                "Đồng hồ này có kèm hộp sổ gốc không?"
        );

        assertThat(response).isNotNull();
        assertThat(response.auctionId()).isEqualTo(auctionId);
        assertThat(response.question()).isEqualTo("Đồng hồ này có kèm hộp sổ gốc không?");
        assertThat(response.status()).isEqualTo(InquiryStatus.PENDING);
        assertThat(response.maskedSender()).isNotBlank();
        assertThat(response.maskedSender()).isNotEqualTo(buyerId.toString());

        ArgumentCaptor<AuctionInquiry> captor = ArgumentCaptor.forClass(AuctionInquiry.class);
        verify(inquiryRepository).save(captor.capture());
        AuctionInquiry saved = captor.getValue();
        assertThat(saved.getSenderId()).isEqualTo(buyerId);
        assertThat(saved.getStatus()).isEqualTo(InquiryStatus.PENDING);
    }

    @Test
    @DisplayName("Tạo Inquiry thành công trên phiên SCHEDULED trước giờ mở phiên")
    void createInquiry_success_scheduledAuction() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.SCHEDULED,
                VisibilityType.PUBLIC,
                Set.of(),
                now.plusSeconds(3600),
                now.plusSeconds(7200)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(inquiryRepository.save(any(AuctionInquiry.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionInquiryResponse response = service.createInquiry(
                auctionId,
                buyerId,
                "Tôi có thể xem trước sản phẩm tại showroom không?"
        );

        assertThat(response.status()).isEqualTo(InquiryStatus.PENDING);
    }

    @Test
    @DisplayName("Tạo Inquiry: phiên không tồn tại -> ném AUCTION_NOT_FOUND")
    void createInquiry_auctionNotFound_throwsException() {
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createInquiry(auctionId, buyerId, "Câu hỏi test"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_FOUND));
    }

    @Test
    @DisplayName("Tạo Inquiry: phiên RESTRICTED và người hỏi là outsider -> ném AUCTION_NOT_FOUND (fail-closed)")
    void createInquiry_restrictedOutsider_throwsAuctionNotFound() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.RESTRICTED,
                Set.of(allowedBidderId),
                now.minusSeconds(100),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> service.createInquiry(auctionId, outsiderId, "Câu hỏi từ outsider"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_FOUND));
    }

    @Test
    @DisplayName("Tạo Inquiry: phiên RESTRICTED và người hỏi nằm trong allowedBidders -> thành công")
    void createInquiry_restrictedAllowedBidder_success() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.RESTRICTED,
                Set.of(allowedBidderId),
                now.minusSeconds(100),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(inquiryRepository.save(any(AuctionInquiry.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionInquiryResponse response = service.createInquiry(
                auctionId,
                allowedBidderId,
                "Câu hỏi từ khách VIP trong danh sách kín"
        );

        assertThat(response.status()).isEqualTo(InquiryStatus.PENDING);
    }

    @Test
    @DisplayName("Tạo Inquiry: Seller tự đặt câu hỏi trên phiên của mình -> ném SELLER_CANNOT_INQUIRE (403)")
    void createInquiry_sellerOwnAuction_throwsForbidden() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(100),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> service.createInquiry(auctionId, sellerId, "Seller tự hỏi"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.SELLER_CANNOT_INQUIRE));
    }

    @Test
    @DisplayName("Tạo Inquiry: Phiên đã kết thúc (SETTLED / COMPLETED / CANCELLED) -> ném AUCTION_NOT_ACCEPTING_INQUIRIES (422)")
    void createInquiry_terminalStatus_throwsNotAccepting() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.SETTLED,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(7200),
                now.minusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> service.createInquiry(auctionId, buyerId, "Hỏi sau khi đã settle"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_ACCEPTING_INQUIRIES));
    }

    @Test
    @DisplayName("Tạo Inquiry: Phiên đã quá thời gian kết thúc endTime -> ném AUCTION_NOT_ACCEPTING_INQUIRIES (422)")
    void createInquiry_pastEndTime_throwsNotAccepting() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(7200),
                now.minusSeconds(10) // endTime đã qua
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> service.createInquiry(auctionId, buyerId, "Hỏi khi đã hết giờ"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_ACCEPTING_INQUIRIES));
    }

    // =========================================================================
    // 2. LIST INQUIRIES TESTS
    // =========================================================================

    @Test
    @DisplayName("Xem danh sách Inquiries: phiên PUBLIC cho phép Guest (viewerId null)")
    void listInquiries_publicAuction_guestAllowed() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        AuctionInquiry inquiry1 = AuctionInquiry.create(UUID.randomUUID(), auctionId, buyerId, "Câu hỏi 1", now.minusSeconds(60));
        Page<AuctionInquiry> page = new PageImpl<>(List.of(inquiry1), PageRequest.of(0, 20), 1);
        when(inquiryRepository.findByAuctionId(eq(auctionId), eq(null), any(Pageable.class))).thenReturn(page);

        PageResponse<AuctionInquiryResponse> result = service.listInquiries(
                auctionId,
                null,
                false,
                null,
                PageRequest.of(0, 20)
        );

        assertThat(result.items()).hasSize(1);
        assertThat(result.items().get(0).question()).isEqualTo("Câu hỏi 1");
    }

    @Test
    @DisplayName("Xem danh sách Inquiries: phiên RESTRICTED chặn outsider -> ném AUCTION_NOT_FOUND")
    void listInquiries_restrictedAuction_outsiderRejected() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.RESTRICTED,
                Set.of(allowedBidderId),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> service.listInquiries(auctionId, outsiderId, false, null, PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_FOUND));
    }

    @Test
    @DisplayName("Xem danh sách Inquiries: phiên RESTRICTED cho phép Admin xem")
    void listInquiries_restrictedAuction_adminAllowed() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.RESTRICTED,
                Set.of(allowedBidderId),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        Page<AuctionInquiry> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(inquiryRepository.findByAuctionId(eq(auctionId), eq(null), any(Pageable.class))).thenReturn(emptyPage);

        PageResponse<AuctionInquiryResponse> result = service.listInquiries(
                auctionId,
                UUID.randomUUID(),
                true, // isAdmin = true
                null,
                PageRequest.of(0, 20)
        );

        assertThat(result.items()).isEmpty();
    }

    @Test
    @DisplayName("Xem danh sách Inquiries với bộ lọc trạng thái PENDING")
    void listInquiries_statusFilter_delegatesCorrectly() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        Page<AuctionInquiry> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(inquiryRepository.findByAuctionId(eq(auctionId), eq(InquiryStatus.PENDING), any(Pageable.class))).thenReturn(emptyPage);

        PageResponse<AuctionInquiryResponse> result = service.listInquiries(
                auctionId,
                null,
                false,
                InquiryStatus.PENDING,
                PageRequest.of(0, 20)
        );

        assertThat(result.items()).isEmpty();
        verify(inquiryRepository).findByAuctionId(eq(auctionId), eq(InquiryStatus.PENDING), any(Pageable.class));
    }

    // =========================================================================
    // 3. ANSWER INQUIRY TESTS
    // =========================================================================

    @Test
    @DisplayName("Seller trả lời câu hỏi phiên của mình thành công -> chuyển sang ANSWERED")
    void answerInquiry_success() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        AuctionInquiry inquiry = AuctionInquiry.create(inquiryId, auctionId, buyerId, "Tình trạng dây đeo?", now.minusSeconds(500));
        when(inquiryRepository.findByIdAndAuctionIdForUpdate(inquiryId, auctionId)).thenReturn(Optional.of(inquiry));
        when(inquiryRepository.save(any(AuctionInquiry.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionInquiryResponse response = service.answerInquiry(
                auctionId,
                inquiryId,
                sellerId,
                "Dây đeo kim loại nguyên bản chưa qua đánh bóng."
        );

        assertThat(response.status()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(response.answer()).isEqualTo("Dây đeo kim loại nguyên bản chưa qua đánh bóng.");
        assertThat(response.answeredAt()).isEqualTo(now);
    }

    @Test
    @DisplayName("Seller khác cố trả lời câu hỏi phiên không thuộc sở hữu -> ném FORBIDDEN_SELLER_OWNERSHIP (403)")
    void answerInquiry_nonOwnerSeller_throwsForbidden() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        UUID anotherSellerId = UUID.randomUUID();
        assertThatThrownBy(() -> service.answerInquiry(auctionId, inquiryId, anotherSellerId, "Câu trả lời trái phép"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP));
    }

    @Test
    @DisplayName("Xem danh sách Inquiries: phiên DRAFT bị ẩn với người mua/guest (404), nhưng Seller sở hữu và Admin xem được")
    void listInquiries_draftAuction_visibility() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.DRAFT,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        // Guest / Buyer khác xem DRAFT -> 404
        assertThatThrownBy(() -> service.listInquiries(auctionId, buyerId, false, null, PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.AUCTION_NOT_FOUND));

        // Seller owner xem DRAFT -> OK
        Page<AuctionInquiry> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(inquiryRepository.findByAuctionId(eq(auctionId), eq(null), any(Pageable.class))).thenReturn(emptyPage);

        PageResponse<AuctionInquiryResponse> ownerResult = service.listInquiries(auctionId, sellerId, false, null, PageRequest.of(0, 20));
        assertThat(ownerResult.items()).isEmpty();

        // Admin xem DRAFT -> OK
        PageResponse<AuctionInquiryResponse> adminResult = service.listInquiries(auctionId, UUID.randomUUID(), true, null, PageRequest.of(0, 20));
        assertThat(adminResult.items()).isEmpty();
    }

    @Test
    @DisplayName("Admin không phải là Seller sở hữu phiên cố trả lời câu hỏi -> ném FORBIDDEN_SELLER_OWNERSHIP (403)")
    void answerInquiry_adminNotOwner_throwsForbidden() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        UUID adminId = UUID.randomUUID();
        assertThatThrownBy(() -> service.answerInquiry(auctionId, inquiryId, adminId, "Admin trả lời"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP));
    }

    @Test
    @DisplayName("Inquiry thuộc Auction A nhưng gọi qua Auction B trên path -> ném INQUIRY_NOT_FOUND (404)")
    void answerInquiry_wrongAuctionIdOnPath_throwsNotFound() {
        UUID wrongAuctionId = UUID.randomUUID();
        Auction auctionB = buildAuction(
                wrongAuctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(wrongAuctionId)).thenReturn(Optional.of(auctionB));
        when(inquiryRepository.findByIdAndAuctionIdForUpdate(inquiryId, wrongAuctionId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.answerInquiry(wrongAuctionId, inquiryId, sellerId, "Trả lời sai auction"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.INQUIRY_NOT_FOUND));
    }

    @Test
    @DisplayName("Trả lời câu hỏi không tồn tại -> ném INQUIRY_NOT_FOUND (404)")
    void answerInquiry_inquiryNotFound_throwsException() {
        Auction auction = buildAuction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                VisibilityType.PUBLIC,
                Set.of(),
                now.minusSeconds(3600),
                now.plusSeconds(3600)
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(inquiryRepository.findByIdAndAuctionIdForUpdate(inquiryId, auctionId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.answerInquiry(auctionId, inquiryId, sellerId, "Câu trả lời"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(AuctionErrorCode.INQUIRY_NOT_FOUND));
    }
}
