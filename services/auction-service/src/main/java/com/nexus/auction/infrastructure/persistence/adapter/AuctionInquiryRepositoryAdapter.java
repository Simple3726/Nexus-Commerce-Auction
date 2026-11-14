package com.nexus.auction.infrastructure.persistence.adapter;

import com.nexus.auction.application.port.out.AuctionInquiryRepository;
import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionInquiryEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionInquiryJpaRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AuctionInquiryRepositoryAdapter implements AuctionInquiryRepository {

    private final AuctionInquiryJpaRepository jpa;

    public AuctionInquiryRepositoryAdapter(AuctionInquiryJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    @Transactional
    public AuctionInquiry save(AuctionInquiry inquiry) {
        AuctionInquiryEntity entity = toEntity(inquiry);
        AuctionInquiryEntity saved = jpa.saveAndFlush(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<AuctionInquiry> findByIdAndAuctionId(UUID id, UUID auctionId) {
        if (id == null || auctionId == null) {
            return Optional.empty();
        }
        return jpa.findByIdAndAuctionId(id, auctionId).map(this::toDomain);
    }

    @Override
    @Transactional
    public Optional<AuctionInquiry> findByIdAndAuctionIdForUpdate(UUID id, UUID auctionId) {
        if (id == null || auctionId == null) {
            return Optional.empty();
        }
        return jpa.findByIdAndAuctionIdForUpdate(id, auctionId).map(this::toDomain);
    }

    @Override
    public Page<AuctionInquiry> findByAuctionId(UUID auctionId, InquiryStatus status, Pageable pageable) {
        if (auctionId == null) {
            return Page.empty(pageable);
        }
        if (status != null) {
            return jpa.findByAuctionIdAndStatus(auctionId, status, pageable).map(this::toDomain);
        }
        return jpa.findByAuctionId(auctionId, pageable).map(this::toDomain);
    }

    @Override
    public long countByAuctionId(UUID auctionId) {
        if (auctionId == null) {
            return 0L;
        }
        return jpa.countByAuctionId(auctionId);
    }

    public AuctionInquiryEntity toEntity(AuctionInquiry d) {
        return new AuctionInquiryEntity(
                d.getId(),
                d.getAuctionId(),
                d.getSenderId(),
                d.getQuestion(),
                d.getAnswer(),
                d.getAnsweredBy(),
                d.getAnsweredAt(),
                d.getStatus(),
                d.getCreatedAt(),
                d.getUpdatedAt()
        );
    }

    public AuctionInquiry toDomain(AuctionInquiryEntity e) {
        return new AuctionInquiry(
                e.getId(),
                e.getAuctionId(),
                e.getSenderId(),
                e.getQuestion(),
                e.getAnswer(),
                e.getAnsweredBy(),
                e.getAnsweredAt(),
                e.getStatus(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
