package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.infrastructure.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class DisputeServiceImpl implements DisputeService {

    private final DisputeJpaRepository disputeRepository;

    @Override
    @Transactional(readOnly = true)
    public List<DisputeResponse> getAllDisputes() {
        return disputeRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public DisputeResponse getDisputeByCode(String disputeCode) {
        DisputeJpaEntity entity = findEntity(disputeCode)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_DISPUTE_NOT_FOUND, "Dispute case not found: " + disputeCode));
        return toResponse(entity);
    }

    @Override
    @Transactional
    public DisputeResponse arbitrateDispute(ArbitrateDisputeRequest request) {
        String code = request.getDisputeId().trim();

        DisputeJpaEntity entity = findEntity(code)
                .orElseGet(() -> DisputeJpaEntity.builder()
                        .disputeCode(code)
                        .buyerId("USR-101")
                        .buyerName("Verified Buyer")
                        .sellerId("SLR-202")
                        .sellerName("Verified Seller")
                        .itemTitle("Disputed Catalog Item")
                        .escrowAmount(BigDecimal.valueOf(1250))
                        .priority("high")
                        .disputeType("escrow")
                        .typeBadge("ESCROW HOLD")
                        .reasonTitle("Arbitration Case Review")
                        .build()
                );

        String resolutionType = request.getResolutionType() != null && !request.getResolutionType().isBlank()
                ? request.getResolutionType().toLowerCase()
                : "refund_buyer";

        String escrowState = "refund_buyer".equals(resolutionType) ? "refunded" : "released";

        entity.setResolutionType(resolutionType);
        entity.setEscrowState(escrowState);
        entity.setStatus("RESOLVED");
        entity.setTrustPenalty(request.getTrustPenalty() != null ? request.getTrustPenalty() : 10);
        entity.setAdminNotes(request.getAdminNotes() != null ? request.getAdminNotes().trim() : "");
        entity.setResolvedAt(Instant.now());

        DisputeJpaEntity saved = disputeRepository.save(entity);
        log.info("Successfully arbitrated dispute case: code={}, resolution={}, escrowState={}",
                saved.getDisputeCode(), saved.getResolutionType(), saved.getEscrowState());

        return toResponse(saved);
    }

    private Optional<DisputeJpaEntity> findEntity(String codeOrId) {
        Optional<DisputeJpaEntity> byCode = disputeRepository.findByDisputeCodeIgnoreCase(codeOrId);
        if (byCode.isPresent()) {
            return byCode;
        }
        try {
            UUID uuid = UUID.fromString(codeOrId);
            return disputeRepository.findById(uuid);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private DisputeResponse toResponse(DisputeJpaEntity entity) {
        String escrowAmtStr = entity.getEscrowAmount() != null
                ? "$" + entity.getEscrowAmount().setScale(2, RoundingMode.HALF_UP) + " USD"
                : "$0.00 USD";

        return DisputeResponse.builder()
                .id(entity.getDisputeCode())
                .createdTime("Oct 28 • Active Case")
                .priority(entity.getPriority() != null ? entity.getPriority() : "high")
                .type(entity.getDisputeType() != null ? entity.getDisputeType() : "escrow")
                .typeBadge(entity.getTypeBadge() != null ? entity.getTypeBadge() : "ESCROW HOLD")
                .buyer(DisputeResponse.ParticipantDto.builder()
                        .name(entity.getBuyerName() != null ? entity.getBuyerName() : "Verified Buyer")
                        .id(entity.getBuyerId() != null ? entity.getBuyerId() : "USR-101")
                        .trustScore(entity.getBuyerTrustScore() != null ? entity.getBuyerTrustScore() : 90)
                        .build())
                .seller(DisputeResponse.ParticipantDto.builder()
                        .name(entity.getSellerName() != null ? entity.getSellerName() : "Verified Seller")
                        .id(entity.getSellerId() != null ? entity.getSellerId() : "SLR-202")
                        .trustScore(entity.getSellerTrustScore() != null ? entity.getSellerTrustScore() : 85)
                        .build())
                .item(DisputeResponse.DisputeItemDto.builder()
                        .title(entity.getItemTitle() != null ? entity.getItemTitle() : "Disputed Lot")
                        .escrowAmount(escrowAmtStr)
                        .escrowState(entity.getEscrowState() != null ? entity.getEscrowState() : "locked")
                        .build())
                .status(entity.getStatus() != null ? entity.getStatus().toUpperCase() : "OPEN")
                .reason(DisputeResponse.DisputeReasonDto.builder()
                        .title(entity.getReasonTitle() != null ? entity.getReasonTitle() : "Dispute Case")
                        .description(entity.getReasonDesc() != null ? entity.getReasonDesc() : "")
                        .build())
                .resolutionType(entity.getResolutionType())
                .trustPenalty(entity.getTrustPenalty() != null ? String.valueOf(entity.getTrustPenalty()) : "0")
                .adminNotes(entity.getAdminNotes() != null ? entity.getAdminNotes() : "")
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

