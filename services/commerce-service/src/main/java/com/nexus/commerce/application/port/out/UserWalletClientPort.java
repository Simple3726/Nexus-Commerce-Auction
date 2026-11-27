package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface UserWalletClientPort {

    WalletEscrowResult debitBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);

    default WalletEscrowResult settleAndDebitBuyer(
            UUID buyerId,
            BigDecimal totalAmount,
            BigDecimal settleHoldAmount,
            String referenceId,
            String description
    ) {
        return debitBuyer(buyerId, totalAmount, referenceId, description);
    }

    default WalletEscrowResult settleAndDebitBuyer(
            UUID buyerId,
            BigDecimal totalAmount,
            BigDecimal settleHoldAmount,
            String referenceId,
            String holdReferenceId,
            String description
    ) {
        return settleAndDebitBuyer(buyerId, totalAmount, settleHoldAmount, referenceId, description);
    }

    WalletEscrowResult creditSeller(UUID sellerId, BigDecimal amount, String referenceId, String description);

    WalletEscrowResult refundBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);
}
