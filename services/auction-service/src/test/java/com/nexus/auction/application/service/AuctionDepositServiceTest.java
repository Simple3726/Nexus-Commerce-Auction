package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AuctionDepositResponse;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.WalletEscrowPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AuctionDepositServiceTest {

    private final Instant now = Instant.parse("2026-11-12T10:00:00Z");

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private AuctionDepositRepository depositRepository;

    @Mock
    private WalletEscrowPort walletEscrowPort;

    private AuctionDepositService auctionDepositService;

    @BeforeEach
    void setUp() {
        auctionDepositService = new AuctionDepositService(auctionRepository, depositRepository, walletEscrowPort);
    }

    private Auction createAuction(UUID id, UUID sellerId, boolean depositRequired, BigDecimal depositAmount) {
        return new Auction(
                id,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("1000000"),
                new BigDecimal("50000"),
                new BigDecimal("1000000"),
                null,
                now.minusSeconds(60),
                now.plusSeconds(3600),
                0,
                null,
                null,
                depositRequired,
                depositAmount
        );
    }

    @Test
    void placeDeposit_success() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("200000");

        Auction auction = createAuction(auctionId, sellerId, true, depositAmount);
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId)).thenReturn(Optional.empty());

        UUID txId = UUID.randomUUID();
        when(walletEscrowPort.holdDeposit(eq(bidderId), eq(depositAmount), anyString(), eq(auctionId), any())).thenReturn(txId);
        when(depositRepository.save(any(AuctionDeposit.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AuctionDepositResponse response = auctionDepositService.placeDeposit(bidderId, auctionId);

        assertNotNull(response);
        assertEquals(auctionId, response.auctionId());
        assertEquals(bidderId, response.bidderId());
        assertEquals(depositAmount, response.amount());
        assertEquals(AuctionDepositStatus.HELD, response.status());
        assertEquals(txId, response.walletTxId());
    }

    @Test
    void placeDeposit_whenAuctionScheduled_throwsAuctionNotActive() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Auction scheduledAuction = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.SCHEDULED,
                new BigDecimal("1000000"),
                new BigDecimal("50000"),
                new BigDecimal("1000000"),
                null,
                now.plusSeconds(3600),
                now.plusSeconds(7200),
                0,
                null,
                null,
                true,
                new BigDecimal("100000")
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(scheduledAuction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> auctionDepositService.placeDeposit(bidderId, auctionId));
        assertEquals(AuctionErrorCode.AUCTION_NOT_ACTIVE, ex.getErrorCode());
        verifyNoInteractions(walletEscrowPort);
    }

    @Test
    void placeDeposit_whenAuctionNotFound_throwsException() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> auctionDepositService.placeDeposit(bidderId, auctionId));
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    void placeDeposit_whenSellerAttemptsToDeposit_throwsException() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Auction auction = createAuction(auctionId, sellerId, true, new BigDecimal("200000"));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> auctionDepositService.placeDeposit(sellerId, auctionId));
        assertEquals(AuctionErrorCode.SELLER_CANNOT_BID, ex.getErrorCode());
    }

    @Test
    void placeDeposit_whenDepositNotRequired_throwsException() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Auction auction = createAuction(auctionId, sellerId, false, null);
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> auctionDepositService.placeDeposit(bidderId, auctionId));
        assertEquals(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, ex.getErrorCode());
    }

    @Test
    void placeDeposit_whenAlreadyDeposited_throwsConflict() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Auction auction = createAuction(auctionId, sellerId, true, new BigDecimal("200000"));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        AuctionDeposit existing = AuctionDeposit.create(auctionId, bidderId, new BigDecimal("200000"), UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId)).thenReturn(Optional.of(existing));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> auctionDepositService.placeDeposit(bidderId, auctionId));
        assertEquals(AuctionErrorCode.DEPOSIT_ALREADY_EXISTS, ex.getErrorCode());
    }

    @Test
    void releaseNonWinnerDeposits_refundsNonWinnersAndKeepsWinner() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID nonWinnerId = UUID.randomUUID();

        AuctionDeposit winnerDep = AuctionDeposit.create(auctionId, winnerId, new BigDecimal("200000"), UUID.randomUUID(), now);
        AuctionDeposit nonWinnerDep = AuctionDeposit.create(auctionId, nonWinnerId, new BigDecimal("200000"), UUID.randomUUID(), now);

        when(depositRepository.findByAuctionIdAndStatus(auctionId, AuctionDepositStatus.HELD))
                .thenReturn(List.of(winnerDep, nonWinnerDep));

        auctionDepositService.releaseNonWinnerDeposits(auctionId, winnerId);

        // Winner deposit should NOT be released
        verify(walletEscrowPort, never()).releaseDeposit(eq(winnerId), any(), anyString(), eq(auctionId), any());
        assertEquals(AuctionDepositStatus.HELD, winnerDep.getStatus());

        // Non-winner deposit should be released
        verify(walletEscrowPort).releaseDeposit(eq(nonWinnerId), eq(new BigDecimal("200000")), anyString(), eq(auctionId), any());
        assertEquals(AuctionDepositStatus.REFUNDED, nonWinnerDep.getStatus());
        verify(depositRepository).save(nonWinnerDep);
    }

    @Test
    void forfeitDepositToSeller_transfersWinnerDepositToSeller() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("200000");

        AuctionDeposit winnerDep = AuctionDeposit.create(auctionId, winnerId, depositAmount, UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId)).thenReturn(Optional.of(winnerDep));

        auctionDepositService.forfeitDepositToSeller(auctionId, winnerId, sellerId, depositAmount);

        verify(walletEscrowPort).forfeitDeposit(eq(winnerId), eq(sellerId), eq(depositAmount), anyString(), eq(auctionId));
        assertEquals(AuctionDepositStatus.FORFEITED, winnerDep.getStatus());
        verify(depositRepository).save(winnerDep);
    }

    @Test
    void releaseAllDeposits_refundsAllHeldDeposits() {
        UUID auctionId = UUID.randomUUID();
        UUID bidder1 = UUID.randomUUID();
        UUID bidder2 = UUID.randomUUID();

        AuctionDeposit dep1 = AuctionDeposit.create(auctionId, bidder1, new BigDecimal("200000"), UUID.randomUUID(), now);
        AuctionDeposit dep2 = AuctionDeposit.create(auctionId, bidder2, new BigDecimal("200000"), UUID.randomUUID(), now);

        when(depositRepository.findByAuctionIdAndStatus(auctionId, AuctionDepositStatus.HELD))
                .thenReturn(List.of(dep1, dep2));

        auctionDepositService.releaseAllDeposits(auctionId);

        verify(walletEscrowPort).releaseDeposit(eq(bidder1), eq(new BigDecimal("200000")), anyString(), eq(auctionId), any());
        verify(walletEscrowPort).releaseDeposit(eq(bidder2), eq(new BigDecimal("200000")), anyString(), eq(auctionId), any());
        assertEquals(AuctionDepositStatus.REFUNDED, dep1.getStatus());
        assertEquals(AuctionDepositStatus.REFUNDED, dep2.getStatus());
        verify(depositRepository).save(dep1);
        verify(depositRepository).save(dep2);
    }

    @Test
    void releaseWinnerDepositOnPayment_refundsWinnerDeposit() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("200000");

        AuctionDeposit winnerDep = AuctionDeposit.create(auctionId, winnerId, depositAmount, UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId)).thenReturn(Optional.of(winnerDep));

        auctionDepositService.releaseWinnerDepositOnPayment(auctionId, winnerId);

        verify(walletEscrowPort).releaseDeposit(eq(winnerId), eq(depositAmount), anyString(), eq(auctionId), any());
        assertEquals(AuctionDepositStatus.REFUNDED, winnerDep.getStatus());
        verify(depositRepository).save(winnerDep);
    }

    @Test
    void settleWinnerDepositOnPayment_settlesHoldViaEscrowAndMarksSettled() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("300000");

        AuctionDeposit winnerDep = AuctionDeposit.create(auctionId, winnerId, depositAmount, UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId)).thenReturn(Optional.of(winnerDep));

        auctionDepositService.settleWinnerDepositOnPayment(auctionId, winnerId);

        verify(walletEscrowPort).settleDeposit(eq(winnerId), eq(depositAmount), anyString(), eq(auctionId), any());
        assertEquals(AuctionDepositStatus.SETTLED, winnerDep.getStatus());
        verify(depositRepository).save(winnerDep);
    }

    @Test
    void markWinnerDepositSettled_marksSettledWithoutCallingEscrowRelease() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("300000");

        AuctionDeposit winnerDep = AuctionDeposit.create(auctionId, winnerId, depositAmount, UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId)).thenReturn(Optional.of(winnerDep));

        auctionDepositService.markWinnerDepositSettled(auctionId, winnerId);

        verifyNoInteractions(walletEscrowPort);
        assertEquals(AuctionDepositStatus.SETTLED, winnerDep.getStatus());
        verify(depositRepository).save(winnerDep);
    }

    @Test
    void rollbackDepositOnFailedBid_releasesHoldAndDeletesDepositRecord() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        BigDecimal depositAmount = new BigDecimal("300000");

        AuctionDeposit dep = AuctionDeposit.create(auctionId, bidderId, depositAmount, UUID.randomUUID(), now);
        when(depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId)).thenReturn(Optional.of(dep));

        auctionDepositService.rollbackDepositOnFailedBid(auctionId, bidderId);

        verify(walletEscrowPort).releaseDeposit(eq(bidderId), eq(depositAmount), anyString(), eq(auctionId), any());
        verify(depositRepository).deleteById(dep.getId());
    }
}
