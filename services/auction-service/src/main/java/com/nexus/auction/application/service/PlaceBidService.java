package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;

@Service
public class PlaceBidService implements PlaceBidUseCase {

    private static final Logger log = LoggerFactory.getLogger(PlaceBidService.class);
    public static final int MAX_CAS_RETRIES = 2;

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final PlaceBidTxExecutor txExecutor;
    private final Clock clock;
    private final boolean antiSnipingEnabled;
    private final WalletBalancePort walletBalancePort;
    private final AuctionDepositRepository depositRepository;
    private final AuctionDepositUseCase depositService;

    @Autowired
    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            PlaceBidTxExecutor txExecutor,
            Clock clock,
            @Value("${nexus.auction.anti-sniping-enabled:${ANTI_SNIPING_ENABLED:true}}") boolean antiSnipingEnabled,
            @Autowired(required = false) WalletBalancePort walletBalancePort,
            @Autowired(required = false) AuctionDepositRepository depositRepository,
            @Autowired(required = false) AuctionDepositUseCase depositService
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.txExecutor = txExecutor;
        this.clock = clock;
        this.antiSnipingEnabled = antiSnipingEnabled;
        this.walletBalancePort = walletBalancePort;
        this.depositRepository = depositRepository;
        this.depositService = depositService;
    }

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            PlaceBidTxExecutor txExecutor,
            Clock clock,
            boolean antiSnipingEnabled
    ) {
        this(auctions, bids, txExecutor, clock, antiSnipingEnabled, null, null, null);
    }

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock,
            boolean antiSnipingEnabled
    ) {
        this(auctions, bids, new PlaceBidTxExecutor(auctions, bids, cache, events), clock, antiSnipingEnabled, null, null, null);
    }

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock
    ) {
        this(auctions, bids, cache, events, clock, true);
    }

    @Override
    public BidResult placeBid(PlaceBidCommand cmd) {
        if (cmd.idempotencyKey() == null || cmd.idempotencyKey().isBlank() || cmd.idempotencyKey().length() > 100) {
            throw new BusinessException(AuctionErrorCode.INVALID_IDEMPOTENCY_KEY);
        }

        // 1) Idempotency (BR-11 / E5): cùng Idempotency-Key -> trả lại kết quả cũ mà không cộng bước giá lần 2
        Optional<Bid> existing = bids.findByAuctionIdAndBidderIdAndIdempotencyKey(
                cmd.auctionId(), cmd.bidderId(), cmd.idempotencyKey()
        );
        if (existing.isPresent()) {
            Bid b = existing.get();
            BigDecimal currentPrice = auctions.findById(cmd.auctionId())
                    .map(Auction::getCurrentPrice)
                    .orElse(b.amount());
            return new BidResult(b.id(), b.auctionId(), b.amount(), currentPrice, b.placedAt());
        }

        Instant now = clock.instant();
        boolean autoDeposited = false;

        // 2) Smart Wallet Balance Check & Auto-Deposit 10% on first bid (ngoài DB transaction để không giữ lock khi gọi HTTP)
        if (walletBalancePort != null || depositService != null) {
            autoDeposited = verifyWalletAndAutoDeposit(cmd, now);
        }

        // 3) CAS Retry loop với từng transaction độc lập (REQUIRES_NEW)
        try {
            for (int attempt = 0; attempt <= MAX_CAS_RETRIES; attempt++) {
                try {
                    return txExecutor.executeBidAttempt(cmd, now, antiSnipingEnabled);
                } catch (OptimisticLockingFailureException e) {
                    if (attempt >= MAX_CAS_RETRIES) {
                        throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
                    }
                }
            }
            throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
        } catch (RuntimeException ex) {
            if (autoDeposited && depositService != null) {
                try {
                    depositService.rollbackDepositOnFailedBid(cmd.auctionId(), cmd.bidderId());
                } catch (Exception rollbackEx) {
                    log.error("Failed to rollback auto-deposit for bidder={} auction={} after failed bid: {}",
                            cmd.bidderId(), cmd.auctionId(), rollbackEx.getMessage());
                }
            }
            throw ex;
        }
    }

    private boolean verifyWalletAndAutoDeposit(PlaceBidCommand cmd, Instant now) {
        Auction auction = auctions.findById(cmd.auctionId())
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (cmd.bidderId().equals(auction.getSellerId())) {
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID);
        }
        if (!auction.canAccess(cmd.bidderId(), false)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }
        if (auction.getStatus() != AuctionStatus.ACTIVE
                || now.isBefore(auction.getStartTime())
                || !now.isBefore(auction.getEndTime())) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_ACTIVE);
        }

        BigDecimal minNext = auction.minimumNextBid();
        if (cmd.amount() == null || cmd.amount().compareTo(minNext) < 0) {
            throw new BusinessException(AuctionErrorCode.BID_TOO_LOW,
                    "Giá tối thiểu hợp lệ: " + minNext.toPlainString());
        }

        BigDecimal effectiveBid = (auction.getBuyNowPrice() != null && cmd.amount().compareTo(auction.getBuyNowPrice()) >= 0)
                ? auction.getBuyNowPrice()
                : cmd.amount();

        List<AuctionDeposit> heldDeposits = depositRepository != null
                ? depositRepository.findByBidderIdAndStatus(cmd.bidderId(), AuctionDepositStatus.HELD)
                : List.of();

        Map<UUID, BigDecimal> heldByAuctionId = new HashMap<>();
        for (AuctionDeposit dep : heldDeposits) {
            heldByAuctionId.merge(dep.getAuctionId(), dep.getAmount(), BigDecimal::add);
        }
        BigDecimal thisAuctionHeld = heldByAuctionId.getOrDefault(auction.getId(), BigDecimal.ZERO);

        if (walletBalancePort != null) {
            List<Auction> otherWinning = auctions.findActiveWinningByBidderExcluding(cmd.bidderId(), auction.getId());
            BigDecimal otherNetExposure = BigDecimal.ZERO;
            for (Auction other : otherWinning) {
                BigDecimal otherHeld = heldByAuctionId.getOrDefault(other.getId(), BigDecimal.ZERO);
                BigDecimal otherPrice = other.getCurrentPrice() != null ? other.getCurrentPrice() : BigDecimal.ZERO;
                otherNetExposure = otherNetExposure.add(otherPrice.subtract(otherHeld).max(BigDecimal.ZERO));
            }

            BigDecimal thisNetRequired = effectiveBid.subtract(thisAuctionHeld).max(BigDecimal.ZERO);
            BigDecimal requiredAvailable = thisNetRequired.add(otherNetExposure);

            WalletBalancePort.WalletBalanceSnapshot wallet = walletBalancePort.getBuyerBalance(cmd.bidderId());
            if (wallet == null || !wallet.isActive()) {
                throw new BusinessException(
                        AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE,
                        "Ví Nexus của bạn hiện chưa kích hoạt hoặc đang bị khóa, vui lòng kiểm tra lại ví"
                );
            }
            BigDecimal available = wallet.availableBalance() != null ? wallet.availableBalance() : BigDecimal.ZERO;
            if (available.compareTo(requiredAvailable) < 0) {
                BigDecimal shortfall = requiredAvailable.subtract(available);
                throw new BusinessException(
                        AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE,
                        "Số dư khả dụng trong Ví Nexus không đủ để đặt giá. Bạn cần tối thiểu "
                                + requiredAvailable.stripTrailingZeros().toPlainString()
                                + " VND khả dụng (còn thiếu "
                                + shortfall.stripTrailingZeros().toPlainString()
                                + " VND)."
                );
            }
        }

        if (auction.isDepositRequired() && depositService != null && thisAuctionHeld.compareTo(BigDecimal.ZERO) == 0) {
            depositService.placeDeposit(cmd.bidderId(), auction.getId());
            return true;
        }
        return false;
    }
}
