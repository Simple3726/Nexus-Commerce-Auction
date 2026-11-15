package com.nexus.auction.domain;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AuctionTest {

    private final Instant now = Instant.parse("2026-10-06T10:00:00Z");

    private Auction active() {
        return new Auction(
                UUID.randomUUID(),
                UUID.randomUUID(),
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                now.minusSeconds(60),
                now.plusSeconds(3600),
                0
        );
    }

    // =========================================================================
    // BR-01: SKU Exclusivity (SRS 3.5.1.1)
    // =========================================================================

    @Test
    void br01_createAuction_whenSkuAlreadyHasOpenAuction_throwsConflict() {
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> Auction.create(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        new BigDecimal("100000"),
                        new BigDecimal("10000"),
                        VisibilityType.PUBLIC,
                        now.plus(Duration.ofHours(1)),
                        now.plus(Duration.ofHours(25)),
                        Set.of(),
                        true, // skuAlreadyHasOpenAuction = true
                        0L,
                        now
                )
        );
        assertEquals(AuctionErrorCode.SKU_ALREADY_IN_OPEN_AUCTION, ex.getErrorCode());
    }

    // =========================================================================
    // BR-02: Creation & Configuration Limits (SRS 3.5.1)
    // =========================================================================

    @Test
    void br02_createAuction_validDurationAndSellerQuota_succeeds() {
        UUID sellerId = UUID.randomUUID();
        Instant start = now.plus(Duration.ofHours(1));
        Instant end = start.plus(Duration.ofHours(24));

        Auction auction = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                new BigDecimal("500000"),
                new BigDecimal("50000"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                4L, // 4 open auctions < max 5
                now
        );

        assertEquals(AuctionStatus.SCHEDULED, auction.getStatus());
        assertEquals(new BigDecimal("500000"), auction.getCurrentPrice());
        assertEquals(0, auction.getBidCount());
        assertEquals(end, auction.getOriginalEndTime());
        assertEquals(Auction.DEFAULT_MAX_EXTENSIONS, auction.getMaxExtensions());
    }

    @Test
    void br02_createAuction_durationShorterThan60Minutes_throwsBadRequest() {
        Instant start = now.plus(Duration.ofHours(1));
        Instant end = start.plus(Duration.ofMinutes(59));

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> Auction.create(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        new BigDecimal("100"),
                        new BigDecimal("10"),
                        VisibilityType.PUBLIC,
                        start,
                        end,
                        Set.of(),
                        false,
                        0L,
                        now
                )
        );
        assertEquals(AuctionErrorCode.INVALID_AUCTION_DURATION, ex.getErrorCode());
    }

    @Test
    void br02_createAuction_durationLongerThan168Hours_throwsBadRequest() {
        Instant start = now.plus(Duration.ofHours(1));
        Instant end = start.plus(Duration.ofHours(168).plusMinutes(1));

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> Auction.create(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        new BigDecimal("100"),
                        new BigDecimal("10"),
                        VisibilityType.PUBLIC,
                        start,
                        end,
                        Set.of(),
                        false,
                        0L,
                        now
                )
        );
        assertEquals(AuctionErrorCode.INVALID_AUCTION_DURATION, ex.getErrorCode());
    }

    @Test
    void br02_createAuction_whenSellerReachesMaxActiveAuctions_throwsUnprocessableEntity() {
        Instant start = now.plus(Duration.ofHours(1));
        Instant end = start.plus(Duration.ofHours(2));

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> Auction.create(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        new BigDecimal("100"),
                        new BigDecimal("10"),
                        VisibilityType.PUBLIC,
                        start,
                        end,
                        Set.of(),
                        false,
                        5L, // Reached max 5 active auctions per seller
                        now
                )
        );
        assertEquals(AuctionErrorCode.SELLER_MAX_ACTIVE_AUCTIONS_EXCEEDED, ex.getErrorCode());
    }

    @Test
    void br02_createAuction_restrictedWithoutAllowedBidders_throwsBadRequest() {
        Instant start = now.plus(Duration.ofHours(1));
        Instant end = start.plus(Duration.ofHours(2));

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> Auction.create(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        new BigDecimal("100"),
                        new BigDecimal("10"),
                        VisibilityType.RESTRICTED,
                        start,
                        end,
                        Set.of(),
                        false,
                        0L,
                        now
                )
        );
        assertEquals(AuctionErrorCode.RESTRICTED_AUCTION_REQUIRES_BIDDERS, ex.getErrorCode());
    }

    // =========================================================================
    // BR-05: Lock Configuration When Opened (UC-AUC-05)
    // =========================================================================

    @Test
    void br05_configure_whenScheduledAndZeroBids_updatesSuccessfully() {
        Instant start = now.plus(Duration.ofHours(2));
        Instant end = start.plus(Duration.ofHours(10));
        Auction scheduled = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                new BigDecimal("1000"),
                new BigDecimal("100"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                0L,
                now
        );

        UUID vipBidder = UUID.randomUUID();
        Instant newStart = now.plus(Duration.ofHours(3));
        Instant newEnd = newStart.plus(Duration.ofHours(24));

        scheduled.configure(
                new BigDecimal("2000"),
                new BigDecimal("200"),
                newStart,
                newEnd,
                VisibilityType.RESTRICTED,
                List.of(vipBidder),
                now.plusSeconds(30)
        );

        assertEquals(new BigDecimal("2000"), scheduled.getStartingPrice());
        assertEquals(new BigDecimal("2000"), scheduled.getCurrentPrice());
        assertEquals(new BigDecimal("200"), scheduled.getBidIncrement());
        assertEquals(newStart, scheduled.getStartTime());
        assertEquals(newEnd, scheduled.getEndTime());
        assertEquals(newEnd, scheduled.getOriginalEndTime());
        assertEquals(VisibilityType.RESTRICTED, scheduled.getVisibility());
        assertTrue(scheduled.getAllowedBidderIds().contains(vipBidder));
    }

    @Test
    void br05_configure_whenAlreadyActive_throwsConfigurationLocked() {
        Auction activeAuction = active();

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> activeAuction.configure(
                        new BigDecimal("500"),
                        new BigDecimal("50"),
                        now.plus(Duration.ofHours(1)),
                        now.plus(Duration.ofHours(5)),
                        VisibilityType.PUBLIC,
                        Set.of(),
                        now
                )
        );
        assertEquals(AuctionErrorCode.AUCTION_CONFIGURATION_LOCKED, ex.getErrorCode());
    }

    // =========================================================================
    // BR-09: Self-Bidding Prevention & Bid Increment Rules
    // =========================================================================

    @Test
    void firstBidMustReachStartingPrice() {
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> active().placeBid(UUID.randomUUID(), new BigDecimal("50"), now)
        );
        assertEquals(AuctionErrorCode.BID_TOO_LOW, ex.getErrorCode());
    }

    @Test
    void validBidUpdatesHighestBidderAndIncrementRequirement() {
        var a = active();
        var bidder1 = UUID.randomUUID();
        var bidder2 = UUID.randomUUID();

        a.placeBid(bidder1, new BigDecimal("100"), now);
        assertEquals(bidder1, a.getHighestBidderId());
        assertEquals(1, a.getBidCount());
        assertEquals(new BigDecimal("110"), a.minimumNextBid());

        // Second bid below currentPrice + bidIncrement (110) must fail
        assertThrows(BusinessException.class, () -> a.placeBid(bidder2, new BigDecimal("109.99"), now));

        // Second bid >= 110 succeeds
        BidPlaced secondEvent = a.placeBid(bidder2, new BigDecimal("110"), now);
        assertEquals(bidder1, secondEvent.previousBidderId());
        assertEquals(bidder2, a.getHighestBidderId());
        assertEquals(new BigDecimal("110"), a.getCurrentPrice());
        assertEquals(2, a.getBidCount());
    }

    @Test
    void sellerCannotBid() {
        var a = active();
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> a.placeBid(a.getSellerId(), new BigDecimal("200"), now)
        );
        assertEquals(AuctionErrorCode.SELLER_CANNOT_BID, ex.getErrorCode());
    }

    // =========================================================================
    // BR-10: Anti-Sniping (Last 5 minutes -> +5 minutes, max 2 times)
    // =========================================================================

    @Test
    void br10_antiSniping_bidInLast30Seconds_extendsEndTimeUpToTwoTimesMaximum() {
        Instant startTime = now.minus(Duration.ofHours(1));
        Instant initialEndTime = now.plus(Duration.ofSeconds(20)); // Within last 30 seconds!
        Auction auction = new Auction(
                UUID.randomUUID(),
                UUID.randomUUID(),
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                startTime,
                initialEndTime,
                0
        );

        // 1st bid in last 30 seconds -> extends by +5m (extensionCount = 1)
        BidPlaced first = auction.placeBid(UUID.randomUUID(), new BigDecimal("100"), now, true);
        assertTrue(first.antiSnipingExtended());
        assertEquals(1, auction.getExtensionCount());
        assertEquals(initialEndTime.plus(Duration.ofMinutes(5)), auction.getEndTime());
        assertEquals(initialEndTime, auction.getOriginalEndTime());

        // Move time to 20 seconds before the new endTime -> 2nd extension (+5m, extensionCount = 2)
        Instant secondBidTime = auction.getEndTime().minus(Duration.ofSeconds(20));
        BidPlaced second = auction.placeBid(UUID.randomUUID(), new BigDecimal("110"), secondBidTime, true);
        assertTrue(second.antiSnipingExtended());
        assertEquals(2, auction.getExtensionCount());
        assertEquals(initialEndTime.plus(Duration.ofMinutes(10)), auction.getEndTime());

        // 3rd bid in last 30 seconds -> max_extensions (2) reached, NO further extension!
        Instant thirdBidTime = auction.getEndTime().minus(Duration.ofSeconds(10));
        BidPlaced third = auction.placeBid(UUID.randomUUID(), new BigDecimal("120"), thirdBidTime, true);
        assertFalse(third.antiSnipingExtended());
        assertEquals(2, auction.getExtensionCount());
        assertEquals(initialEndTime.plus(Duration.ofMinutes(10)), auction.getEndTime());
    }

    @Test
    void br10_antiSniping_whenDisabledOrOutsideWindow_doesNotExtend() {
        Instant initialEndTime = now.plus(Duration.ofMinutes(3));
        Auction auction = new Auction(
                UUID.randomUUID(),
                UUID.randomUUID(),
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                now.minusSeconds(60),
                initialEndTime,
                0
        );

        BidPlaced event = auction.placeBid(UUID.randomUUID(), new BigDecimal("100"), now, false);
        assertFalse(event.antiSnipingExtended());
        assertEquals(0, auction.getExtensionCount());
        assertEquals(initialEndTime, auction.getEndTime());
    }

    // =========================================================================
    // Lifecycle, Audit Cancellation & Settlement (BR-07, BR-08, BR-12, BR-13, BR-14)
    // =========================================================================

    @Test
    void cancelBySeller_onlyAllowedWhenZeroBids_andRecordsAuditFields() {
        Auction a = active();
        a.cancelBySeller(a.getSellerId(), "Phát hiện lỗi ngoại quan sản phẩm", now);

        assertEquals(AuctionStatus.CANCELLED, a.getStatus());
        assertEquals(a.getSellerId(), a.getCancelledBy());
        assertEquals(now, a.getCancelledAt());
        assertEquals("Phát hiện lỗi ngoại quan sản phẩm", a.getCancelReason());
        assertEquals(Boolean.FALSE, a.getCancelledByAdmin());

        // Once a bid is placed, seller cannot cancel
        Auction withBid = active();
        withBid.placeBid(UUID.randomUUID(), new BigDecimal("100"), now);
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> withBid.cancelBySeller(withBid.getSellerId(), "Giá thấp quá", now)
        );
        assertEquals(AuctionErrorCode.CANNOT_CANCEL_AUCTION_WITH_BIDS, ex.getErrorCode());
    }

    @Test
    void settleAndPaymentLifecycle_transitionsCorrectlyToCompletedOrUnpaid() {
        Auction a = active();
        UUID winner = UUID.randomUUID();
        a.placeBid(winner, new BigDecimal("150"), now);

        Instant settleTime = a.getEndTime().plusSeconds(1);
        a.settle(settleTime);

        assertEquals(AuctionStatus.SETTLED, a.getStatus());
        assertEquals(winner, a.getWinnerId());
        assertEquals(new BigDecimal("150"), a.getFinalPrice());
        assertEquals(PaymentStatus.PENDING, a.getPaymentStatus());
        assertEquals(settleTime.plus(Duration.ofHours(24)), a.getPaymentDeadlineAt());

        // Complete payment -> COMPLETED
        a.markCompleted(settleTime.plusSeconds(600));
        assertEquals(AuctionStatus.COMPLETED, a.getStatus());
        assertEquals(PaymentStatus.PAID, a.getPaymentStatus());

        // Force-cancel on COMPLETED must be rejected (E7)
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> a.forceCancelByAdmin(UUID.randomUUID(), "Emergency", settleTime.plusSeconds(700))
        );
        assertEquals(AuctionErrorCode.CANNOT_FORCE_CANCEL_COMPLETED_AUCTION, ex.getErrorCode());
    }

    @Test
    void bidderMaskingAndStatusEnums_workAsExpected() {
        UUID bidderId = UUID.fromString("e1000000-0000-0000-0000-000000004f2a");
        String masked = Bid.maskBidder(bidderId, "TruongPham");
        assertEquals("T***M #4f2a", masked);

        Bid bid = new Bid(UUID.randomUUID(), UUID.randomUUID(), bidderId, new BigDecimal("200"), "idem-1", now);
        assertEquals(BidStatus.WINNING, bid.status());
        assertEquals(BidStatus.OUTBID, bid.withStatus(BidStatus.OUTBID).status());
    }

    // =========================================================================
    // Optional Settings: Buy Now, Reserve Price, Deposit Escrow
    // =========================================================================

    @Test
    void optionalSettings_buyNowValidation() {
        BigDecimal starting = new BigDecimal("100000");

        // Buy now <= starting price should fail
        BusinessException ex1 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, new BigDecimal("100000"), null, false, null));
        assertEquals(AuctionErrorCode.INVALID_BUY_NOW_PRICE, ex1.getErrorCode());

        // Buy now < reserve price should fail
        BusinessException ex2 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, new BigDecimal("150000"), new BigDecimal("180000"), false, null));
        assertEquals(AuctionErrorCode.INVALID_BUY_NOW_PRICE, ex2.getErrorCode());

        // Reserve price < starting price should fail
        BusinessException ex3 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, null, new BigDecimal("90000"), false, null));
        assertEquals(AuctionErrorCode.INVALID_AUCTION_PRICE_CONFIG, ex3.getErrorCode());
    }

    @Test
    void optionalSettings_depositValidation() {
        BigDecimal starting = new BigDecimal("1000000");

        // Required but amount null
        BusinessException ex1 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, null, null, true, null));
        assertEquals(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, ex1.getErrorCode());

        // Required but amount <= 0
        BusinessException ex2 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, null, null, true, BigDecimal.ZERO));
        assertEquals(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, ex2.getErrorCode());

        // Required but amount >= 50% of starting price (500,000)
        BusinessException ex3 = assertThrows(BusinessException.class, () ->
                Auction.validateOptionalSettings(starting, null, null, true, new BigDecimal("500000")));
        assertEquals(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, ex3.getErrorCode());

        // Valid deposit amount < 50% (490,000)
        assertDoesNotThrow(() ->
                Auction.validateOptionalSettings(starting, null, null, true, new BigDecimal("490000")));
    }

    @Test
    void buyNow_capsBidAmount_bypassesAntiSniping_andSettlesImmediately() {
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        BigDecimal starting = new BigDecimal("100000");
        BigDecimal step = new BigDecimal("10000");
        BigDecimal buyNow = new BigDecimal("300000");

        Auction a = new Auction(
                UUID.randomUUID(),
                sellerId,
                AuctionStatus.ACTIVE,
                starting,
                step,
                starting,
                null,
                now.minusSeconds(3600),
                now.plusSeconds(30), // inside anti-sniping window (< 120s)
                0,
                buyNow,
                null,
                false,
                null
        );

        // Place bid >= buyNow (e.g. 350,000)
        BidPlaced event = a.placeBid(bidderId, new BigDecimal("350000"), now);

        assertEquals(new BigDecimal("300000"), event.amount(), "Bid amount must be capped to buyNowPrice");
        boolean isBuyNow = a.getBuyNowPrice() != null && event.amount().compareTo(a.getBuyNowPrice()) >= 0;
        assertTrue(isBuyNow, "Event must reach buyNow");
        assertFalse(event.antiSnipingExtended(), "Anti-sniping must NOT extend auction for Buy Now");

        // Settle by Buy Now
        a.settleByBuyNow(bidderId, now);
        assertEquals(AuctionStatus.SETTLED, a.getStatus());
        assertEquals(bidderId, a.getWinnerId());
        assertEquals(new BigDecimal("300000"), a.getFinalPrice());
        assertTrue(a.isEndedByBuyNow());
        assertEquals(now.plus(Duration.ofHours(24)), a.getPaymentDeadlineAt());
    }

    @Test
    void reservePrice_whenReserveNotMet_auctionFails() {
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        BigDecimal starting = new BigDecimal("100000");
        BigDecimal step = new BigDecimal("10000");
        BigDecimal reserve = new BigDecimal("250000");

        Auction a = new Auction(
                UUID.randomUUID(),
                sellerId,
                AuctionStatus.ACTIVE,
                starting,
                step,
                starting,
                null,
                now.minusSeconds(3600),
                now.plusSeconds(10),
                0,
                null,
                reserve,
                false,
                null
        );

        // Highest bid is 200,000 < reserve 250,000
        a.placeBid(bidderId, new BigDecimal("200000"), now);

        // Settle at end time
        Instant settleTime = a.getEndTime().plusSeconds(1);
        a.settle(settleTime);

        assertEquals(AuctionStatus.FAILED, a.getStatus());
        assertEquals("RESERVE_NOT_MET", a.getFailReason());
        assertNull(a.getWinnerId());
    }

    @Test
    void reservePrice_whenReserveMet_auctionSettlesSuccessfully() {
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        BigDecimal starting = new BigDecimal("100000");
        BigDecimal step = new BigDecimal("10000");
        BigDecimal reserve = new BigDecimal("250000");

        Auction a = new Auction(
                UUID.randomUUID(),
                sellerId,
                AuctionStatus.ACTIVE,
                starting,
                step,
                starting,
                null,
                now.minusSeconds(3600),
                now.plusSeconds(10),
                0,
                null,
                reserve,
                false,
                null
        );

        // Highest bid is 260,000 >= reserve 250,000
        a.placeBid(bidderId, new BigDecimal("260000"), now);

        Instant settleTime = a.getEndTime().plusSeconds(1);
        a.settle(settleTime);

        assertEquals(AuctionStatus.SETTLED, a.getStatus());
        assertEquals(bidderId, a.getWinnerId());
        assertEquals(new BigDecimal("260000"), a.getFinalPrice());
        assertNull(a.getFailReason());
    }
}
