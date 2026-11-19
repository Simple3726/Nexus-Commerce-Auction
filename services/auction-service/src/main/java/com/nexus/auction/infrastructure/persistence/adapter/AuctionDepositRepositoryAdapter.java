package com.nexus.auction.infrastructure.persistence.adapter;

import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionDepositEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionDepositJpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class AuctionDepositRepositoryAdapter implements AuctionDepositRepository {

    private final AuctionDepositJpaRepository jpa;

    public AuctionDepositRepositoryAdapter(AuctionDepositJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public AuctionDeposit save(AuctionDeposit deposit) {
        AuctionDepositEntity entity = toEntity(deposit);
        AuctionDepositEntity saved = jpa.saveAndFlush(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<AuctionDeposit> findByAuctionIdAndBidderId(UUID auctionId, UUID bidderId) {
        return jpa.findByAuctionIdAndBidderId(auctionId, bidderId).map(this::toDomain);
    }

    @Override
    public List<AuctionDeposit> findByAuctionId(UUID auctionId) {
        return jpa.findByAuctionId(auctionId).stream().map(this::toDomain).toList();
    }

    @Override
    public List<AuctionDeposit> findByAuctionIdAndStatus(UUID auctionId, AuctionDepositStatus status) {
        return jpa.findByAuctionIdAndStatus(auctionId, status).stream().map(this::toDomain).toList();
    }

    @Override
    public List<AuctionDeposit> findByBidderIdAndStatus(UUID bidderId, AuctionDepositStatus status) {
        if (bidderId == null || status == null) {
            return List.of();
        }
        return jpa.findByBidderIdAndStatus(bidderId, status).stream().map(this::toDomain).toList();
    }

    @Override
    public boolean hasHeldDeposit(UUID auctionId, UUID bidderId) {
        return jpa.existsByAuctionIdAndBidderIdAndStatus(auctionId, bidderId, AuctionDepositStatus.HELD);
    }

    @Override
    public void deleteById(UUID depositId) {
        if (depositId == null) {
            return;
        }
        jpa.deleteById(depositId);
        jpa.flush();
    }

    private AuctionDepositEntity toEntity(AuctionDeposit d) {
        return new AuctionDepositEntity(
                d.getId(),
                d.getAuctionId(),
                d.getBidderId(),
                d.getAmount(),
                d.getStatus(),
                d.getWalletTxId(),
                d.getCreatedAt(),
                d.getUpdatedAt()
        );
    }

    private AuctionDeposit toDomain(AuctionDepositEntity e) {
        return new AuctionDeposit(
                e.getId(),
                e.getAuctionId(),
                e.getBidderId(),
                e.getAmount(),
                e.getStatus(),
                e.getWalletTxId(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
