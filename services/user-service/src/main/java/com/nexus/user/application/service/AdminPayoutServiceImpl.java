package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.AdminReviewPayoutRequest;
import com.nexus.user.application.dto.PayoutResponse;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminPayoutServiceImpl implements AdminPayoutService {

    private final PayoutRequestJpaRepository payoutRepository;
    private final WalletJpaRepository walletRepository;
    private final WalletTransactionJpaRepository transactionRepository;

    @Override
    @Transactional(readOnly = true)
    public Page<PayoutResponse> getPayoutRequests(String status, Pageable pageable) {
        if (status != null && !status.isBlank()) {
            return payoutRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(), pageable)
                    .map(PayoutResponse::fromEntity);
        }
        return payoutRepository.findAll(pageable).map(PayoutResponse::fromEntity);
    }

    @Override
    @Transactional(readOnly = true)
    public PayoutResponse getPayoutById(UUID payoutId) {
        return payoutRepository.findById(payoutId)
                .map(PayoutResponse::fromEntity)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_WALLET_PAYOUT_NOT_FOUND));
    }

    @Override
    @Transactional
    public PayoutResponse reviewPayout(UUID adminId, UUID payoutId, AdminReviewPayoutRequest request) {
        log.info("Admin {} reviewing payout request {} with action {}", adminId, payoutId, request.action());

        PayoutRequestJpaEntity payout = payoutRepository.findById(payoutId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_WALLET_PAYOUT_NOT_FOUND));

        if (!"PENDING".equalsIgnoreCase(payout.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_SELLER_REGISTRATION_ALREADY_PROCESSED, "Payout request already processed");
        }

        WalletJpaEntity wallet = walletRepository.findById(payout.getWalletId())
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_WALLET_NOT_FOUND));

        boolean isCompleted = "COMPLETED".equalsIgnoreCase(request.action());

        if (isCompleted) {
            // Deduct balance and release hold
            BigDecimal balanceBefore = wallet.getBalance();
            BigDecimal balanceAfter = balanceBefore.subtract(payout.getAmount());
            BigDecimal holdBefore = wallet.getHoldBalance() != null ? wallet.getHoldBalance() : BigDecimal.ZERO;
            BigDecimal holdAfter = holdBefore.subtract(payout.getAmount()).max(BigDecimal.ZERO);
            BigDecimal availableBalanceAfter = balanceAfter.subtract(holdAfter).max(BigDecimal.ZERO);
            wallet.setBalance(balanceAfter);
            wallet.setHoldBalance(holdAfter);
            walletRepository.save(wallet);

            // Record Debit Transaction
            WalletTransactionJpaEntity tx = WalletTransactionJpaEntity.builder()
                    .walletId(wallet.getId())
                    .referenceId(payout.getId().toString())
                    .referenceType("WITHDRAWAL")
                    .amount(payout.getAmount())
                    .balanceBefore(balanceBefore)
                    .balanceAfter(balanceAfter)
                    .holdBalanceBefore(holdBefore)
                    .holdBalanceAfter(holdAfter)
                    .availableBalanceAfter(availableBalanceAfter)
                    .direction("DEBIT")
                    .status("COMPLETED")
                    .description("Rút tiền về tài khoản ngân hàng " + payout.getBankCode() + " - " + payout.getBankAccountNumber())
                    .build();
            transactionRepository.save(tx);

            payout.setStatus("COMPLETED");
            payout.setProviderPayoutRef(request.providerPayoutRef());
            payout.setNote(request.note());
            payout.setProcessedBy(adminId);
            payout.setProcessedAt(Instant.now());
            payoutRepository.save(payout);

            log.info("Completed payout request {} for amount {}", payoutId, payout.getAmount());
        } else {
            // REJECTED: release holdBalance back to available balance
            wallet.setHoldBalance(wallet.getHoldBalance().subtract(payout.getAmount()).max(BigDecimal.ZERO));
            walletRepository.save(wallet);

            payout.setStatus("REJECTED");
            payout.setRejectionReason(request.rejectionReason());
            payout.setNote(request.note());
            payout.setProcessedBy(adminId);
            payout.setProcessedAt(Instant.now());
            payoutRepository.save(payout);

            log.info("Rejected payout request {} with reason: {}", payoutId, request.rejectionReason());
        }

        return PayoutResponse.fromEntity(payout);
    }
}

