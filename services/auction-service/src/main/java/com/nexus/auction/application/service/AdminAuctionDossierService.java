package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionTimelineRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.event.AuctionCompleted;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AdminAuctionDossierService {
    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final AuctionDepositRepository deposits;
    private final AuctionTimelineRepository timeline;

    public AdminAuctionDossierService(AuctionRepository auctions, BidRepository bids,
                                     AuctionDepositRepository deposits, AuctionTimelineRepository timeline) {
        this.auctions = auctions;
        this.bids = bids;
        this.deposits = deposits;
        this.timeline = timeline;
    }

    public Dossier get(UUID auctionId) {
        Auction auction = requireAuction(auctionId);
        String orderId = timeline.find(auctionId, AuctionCompleted.TYPE, PageRequest.of(0, 1)).stream()
                .map(AuctionTimelineRepository.Entry::orderId)
                .filter(Objects::nonNull)
                .findFirst().orElse(null);
        return new Dossier(AuctionResponse.fromDomain(auction), orderId);
    }

    public PageResponse<BidHistoryItemResponse> bids(UUID auctionId, Pageable pageable) {
        requireAuction(auctionId);
        Pageable sorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Direction.DESC, "placedAt", "id"));
        return PageResponse.from(bids.findByAuctionIdPaged(auctionId, sorted)
                .map(bid -> BidHistoryItemResponse.fromDomain(bid, null)));
    }

    public List<DepositEntry> deposits(UUID auctionId) {
        requireAuction(auctionId);
        return deposits.findByAuctionId(auctionId).stream()
                .sorted(Comparator.comparing(AuctionDeposit::getCreatedAt).thenComparing(AuctionDeposit::getId))
                .map(deposit -> new DepositEntry(deposit.getId(), deposit.getBidderId(), deposit.getAmount(),
                        deposit.getStatus(), deposit.getWalletTxId(), deposit.getCreatedAt(), deposit.getUpdatedAt()))
                .toList();
    }

    public PageResponse<AuctionTimelineRepository.Entry> timeline(UUID auctionId, String type, Pageable pageable) {
        requireAuction(auctionId);
        return PageResponse.from(timeline.find(auctionId, type, pageable));
    }

    private Auction requireAuction(UUID auctionId) {
        return auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));
    }

    public record Dossier(AuctionResponse auction, String orderId) {}

    public record DepositEntry(UUID id, UUID bidderId, BigDecimal amount, AuctionDepositStatus status,
                               UUID walletTxId, Instant createdAt, Instant updatedAt) {}
}
