package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionDepositResponse;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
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
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuctionDepositService implements AuctionDepositUseCase {

    private static final Logger log = LoggerFactory.getLogger(AuctionDepositService.class);

    private final AuctionRepository auctionRepository;
    private final AuctionDepositRepository depositRepository;
    private final WalletEscrowPort walletEscrowPort;

    public AuctionDepositService(
            AuctionRepository auctionRepository,
            AuctionDepositRepository depositRepository,
            WalletEscrowPort walletEscrowPort
    ) {
        this.auctionRepository = auctionRepository;
        this.depositRepository = depositRepository;
        this.walletEscrowPort = walletEscrowPort;
    }

    @Override
    @Transactional
    public AuctionDepositResponse placeDeposit(UUID bidderId, UUID auctionId) {
        Objects.requireNonNull(bidderId, "bidderId is required");
        Objects.requireNonNull(auctionId, "auctionId is required");

        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(bidderId, false)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        if (auction.getStatus() != AuctionStatus.SCHEDULED && auction.getStatus() != AuctionStatus.ACTIVE) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_ACTIVE, "Chỉ có thể đặt cọc cho phiên sắp mở hoặc đang diễn ra");
        }

        if (bidderId.equals(auction.getSellerId())) {
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID, "Người bán không thể đặt cọc phiên của chính mình");
        }

        if (!auction.isDepositRequired() || auction.getDepositAmount() == null) {
            throw new BusinessException(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, "Phiên đấu giá này không yêu cầu đặt cọc");
        }

        // Kiểm tra xem đã đặt cọc chưa
        Optional<AuctionDeposit> existing = depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId);
        if (existing.isPresent() && existing.get().getStatus() == AuctionDepositStatus.HELD) {
            throw new BusinessException(AuctionErrorCode.DEPOSIT_ALREADY_EXISTS, "Bạn đã đặt cọc cho phiên đấu giá này rồi");
        }

        Instant now = Instant.now();
        BigDecimal amount = auction.getDepositAmount();
        String desc = "Đặt cọc tham gia đấu giá: " + (auction.getProductNameSnapshot() != null ? auction.getProductNameSnapshot() : auctionId.toString());

        // Khóa tiền trong ví Escrow
        UUID txId = walletEscrowPort.holdDeposit(bidderId, amount, auctionId, desc);

        AuctionDeposit deposit;
        if (existing.isPresent()) {
            deposit = existing.get();
            // Cập nhật lại trạng thái nếu trước đó từng được hoàn tiền
            deposit = new AuctionDeposit(deposit.getId(), auctionId, bidderId, amount, AuctionDepositStatus.HELD, txId, deposit.getCreatedAt(), now);
        } else {
            deposit = AuctionDeposit.create(auctionId, bidderId, amount, txId, now);
        }

        AuctionDeposit saved = depositRepository.save(deposit);
        log.info("Placed deposit {} for bidder {} on auction {}", saved.getId(), bidderId, auctionId);
        return AuctionDepositResponse.fromDomain(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionDepositResponse getMyDeposit(UUID bidderId, UUID auctionId) {
        if (bidderId == null || auctionId == null) {
            return null;
        }
        return depositRepository.findByAuctionIdAndBidderId(auctionId, bidderId)
                .map(AuctionDepositResponse::fromDomain)
                .orElse(null);
    }

    @Override
    @Transactional
    public void releaseNonWinnerDeposits(UUID auctionId, UUID winnerId) {
        List<AuctionDeposit> heldDeposits = depositRepository.findByAuctionIdAndStatus(auctionId, AuctionDepositStatus.HELD);
        Instant now = Instant.now();

        for (AuctionDeposit dep : heldDeposits) {
            if (winnerId != null && winnerId.equals(dep.getBidderId())) {
                continue; // Giữ cọc của người thắng cho đến khi thanh toán xong
            }
            try {
                walletEscrowPort.releaseDeposit(dep.getBidderId(), dep.getAmount(), auctionId, "Hoàn trả tiền cọc đấu giá (không thắng)");
                dep.markRefunded(now);
                depositRepository.save(dep);
                log.info("Refunded deposit for non-winner {} on auction {}", dep.getBidderId(), auctionId);
            } catch (Exception ex) {
                log.error("Failed to release non-winner deposit for bidder={} auction={}: {}", dep.getBidderId(), auctionId, ex.getMessage());
            }
        }
    }

    @Override
    @Transactional
    public void forfeitDepositToSeller(UUID auctionId, UUID winnerId, UUID sellerId, BigDecimal depositAmount) {
        Optional<AuctionDeposit> opt = depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId);
        Instant now = Instant.now();

        if (opt.isPresent() && opt.get().getStatus() == AuctionDepositStatus.HELD) {
            AuctionDeposit dep = opt.get();
            try {
                // Q3: Tịch thu cọc của winner và chuyển cho seller
                walletEscrowPort.forfeitDeposit(winnerId, sellerId, dep.getAmount(), auctionId);
                dep.markForfeited(now);
                depositRepository.save(dep);
                log.info("Forfeited deposit {} of winner {} to seller {} for auction {}", dep.getId(), winnerId, sellerId, auctionId);
            } catch (Exception ex) {
                log.error("Failed to forfeit deposit for winner={} auction={}: {}", winnerId, auctionId, ex.getMessage());
            }
        }
    }

    @Override
    @Transactional
    public void releaseAllDeposits(UUID auctionId) {
        List<AuctionDeposit> heldDeposits = depositRepository.findByAuctionIdAndStatus(auctionId, AuctionDepositStatus.HELD);
        Instant now = Instant.now();

        for (AuctionDeposit dep : heldDeposits) {
            try {
                walletEscrowPort.releaseDeposit(dep.getBidderId(), dep.getAmount(), auctionId, "Hoàn trả tiền cọc đấu giá (phiên kết thúc/hủy)");
                dep.markRefunded(now);
                depositRepository.save(dep);
                log.info("Refunded deposit {} for bidder {} on cancelled/failed auction {}", dep.getId(), dep.getBidderId(), auctionId);
            } catch (Exception ex) {
                log.error("Failed to release deposit for bidder={} auction={}: {}", dep.getBidderId(), auctionId, ex.getMessage());
            }
        }
    }

    @Override
    @Transactional
    public void releaseWinnerDepositOnPayment(UUID auctionId, UUID winnerId) {
        Optional<AuctionDeposit> opt = depositRepository.findByAuctionIdAndBidderId(auctionId, winnerId);
        Instant now = Instant.now();

        if (opt.isPresent() && opt.get().getStatus() == AuctionDepositStatus.HELD) {
            AuctionDeposit dep = opt.get();
            try {
                walletEscrowPort.releaseDeposit(winnerId, dep.getAmount(), auctionId, "Hoàn trả tiền cọc sau khi hoàn tất thanh toán đơn hàng đấu giá");
                dep.markRefunded(now);
                depositRepository.save(dep);
                log.info("Released winner deposit {} for winner {} on auction {}", dep.getId(), winnerId, auctionId);
            } catch (Exception ex) {
                log.error("Failed to release winner deposit for winner={} auction={}: {}", winnerId, auctionId, ex.getMessage());
            }
        }
    }
}
