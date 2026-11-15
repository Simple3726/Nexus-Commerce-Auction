package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@Slf4j
public class DisputeServiceImpl implements DisputeService {

    private final DisputeJpaRepository disputeRepository;

    @Autowired(required = false)
    private OrderRepository orderRepository;

    @Autowired(required = false)
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @Autowired(required = false)
    private UserWalletClientPort userWalletClientPort;

    @Autowired(required = false)
    private OrderApplicationService orderApplicationService;

    public DisputeServiceImpl(DisputeJpaRepository disputeRepository) {
        this.disputeRepository = disputeRepository;
    }

    @Autowired
    public DisputeServiceImpl(DisputeJpaRepository disputeRepository,
                              @Autowired(required = false) OrderRepository orderRepository,
                              @Autowired(required = false) OrderStatusHistoryRepository orderStatusHistoryRepository,
                              @Autowired(required = false) UserWalletClientPort userWalletClientPort,
                              @Autowired(required = false) OrderApplicationService orderApplicationService) {
        this.disputeRepository = disputeRepository;
        this.orderRepository = orderRepository;
        this.orderStatusHistoryRepository = orderStatusHistoryRepository;
        this.userWalletClientPort = userWalletClientPort;
        this.orderApplicationService = orderApplicationService;
    }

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

        // AC 3: Tích hợp giải ngân Escrow khi Admin phân xử trên AdminDisputeController
        handleEscrowArbitration(saved, resolutionType, request.getAdminNotes());

        return toResponse(saved);
    }

    private void handleEscrowArbitration(DisputeJpaEntity dispute, String resolutionType, String adminNotes) {
        if ("refund_buyer".equalsIgnoreCase(resolutionType)) {
            if (dispute.getOrderId() != null && orderRepository != null) {
                orderRepository.findById(dispute.getOrderId()).ifPresent(order -> {
                    OrderStatus old = order.getStatus();
                    order.setStatus(OrderStatus.REFUNDED);
                    order.setStatusLockedByAdmin(false);
                    order.setUpdatedAt(Instant.now());
                    Order updated = orderRepository.save(order);

                    if (orderStatusHistoryRepository != null) {
                        orderStatusHistoryRepository.save(OrderStatusHistory.builder()
                                .historyId(UUID.randomUUID())
                                .orderId(updated.getOrderId())
                                .oldStatus(old != null ? old.name() : null)
                                .newStatus(OrderStatus.REFUNDED.name())
                                .changedBy(UUID.fromString("00000000-0000-0000-0000-000000000001"))
                                .actorRole("ADMIN")
                                .changedAt(Instant.now())
                                .note("Phân xử tranh chấp " + dispute.getDisputeCode() + ": hoàn tiền cho buyer. " + (adminNotes != null ? adminNotes : ""))
                                .build());
                    }

                    if (orderApplicationService != null) {
                        orderApplicationService.refundOrderToBuyer(updated, adminNotes);
                    } else if (userWalletClientPort != null && updated.getUserId() != null) {
                        BigDecimal refundAmt = updated.getTotalAmount() != null ? updated.getTotalAmount() : dispute.getEscrowAmount();
                        userWalletClientPort.refundBuyer(
                                updated.getUserId(),
                                refundAmt,
                                dispute.getDisputeCode(),
                                "Hoàn tiền tranh chấp " + dispute.getDisputeCode()
                        );
                    }
                });
            } else if (userWalletClientPort != null && dispute.getBuyerId() != null) {
                try {
                    UUID buyerUuid = UUID.fromString(dispute.getBuyerId());
                    BigDecimal refundAmt = dispute.getEscrowAmount() != null ? dispute.getEscrowAmount() : BigDecimal.ZERO;
                    if (refundAmt.compareTo(BigDecimal.ZERO) > 0) {
                        userWalletClientPort.refundBuyer(
                                buyerUuid,
                                refundAmt,
                                dispute.getDisputeCode(),
                                "Hoàn tiền tranh chấp " + dispute.getDisputeCode()
                        );
                    }
                } catch (IllegalArgumentException ex) {
                    log.warn("buyerId '{}' is not a valid UUID, skipping wallet refund for dispute {}", dispute.getBuyerId(), dispute.getDisputeCode());
                } catch (Exception ex) {
                    log.error("Failed to refund buyer wallet for dispute {}: {}", dispute.getDisputeCode(), ex.getMessage());
                }
            }
        } else if ("release_seller".equalsIgnoreCase(resolutionType)) {
            if (dispute.getOrderId() != null && orderRepository != null) {
                orderRepository.findById(dispute.getOrderId()).ifPresent(order -> {
                    OrderStatus old = order.getStatus();
                    order.setStatus(OrderStatus.DELIVERED);
                    order.setCompletedAt(Instant.now());
                    order.setStatusLockedByAdmin(false);
                    order.setUpdatedAt(Instant.now());
                    Order updated = orderRepository.save(order);

                    if (orderStatusHistoryRepository != null) {
                        orderStatusHistoryRepository.save(OrderStatusHistory.builder()
                                .historyId(UUID.randomUUID())
                                .orderId(updated.getOrderId())
                                .oldStatus(old != null ? old.name() : null)
                                .newStatus(OrderStatus.DELIVERED.name())
                                .changedBy(UUID.fromString("00000000-0000-0000-0000-000000000001"))
                                .actorRole("ADMIN")
                                .changedAt(Instant.now())
                                .note("Phân xử tranh chấp " + dispute.getDisputeCode() + ": giải ngân cho seller. " + (adminNotes != null ? adminNotes : ""))
                                .build());
                    }

                    if (orderApplicationService != null) {
                        orderApplicationService.disburseOrderToSeller(updated);
                    }
                });
            } else if (userWalletClientPort != null && dispute.getSellerId() != null) {
                try {
                    UUID sellerUuid = UUID.fromString(dispute.getSellerId());
                    BigDecimal disburseAmt = dispute.getEscrowAmount() != null ? dispute.getEscrowAmount() : BigDecimal.ZERO;
                    if (disburseAmt.compareTo(BigDecimal.ZERO) > 0) {
                        userWalletClientPort.creditSeller(
                                sellerUuid,
                                disburseAmt,
                                dispute.getDisputeCode(),
                                "Giải ngân tranh chấp " + dispute.getDisputeCode()
                        );
                    }
                } catch (IllegalArgumentException ex) {
                    log.warn("sellerId '{}' is not a valid UUID, skipping wallet escrow release for dispute {}", dispute.getSellerId(), dispute.getDisputeCode());
                } catch (Exception ex) {
                    log.error("Failed to release escrow to seller wallet for dispute {}: {}", dispute.getDisputeCode(), ex.getMessage());
                }
            }
        }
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
