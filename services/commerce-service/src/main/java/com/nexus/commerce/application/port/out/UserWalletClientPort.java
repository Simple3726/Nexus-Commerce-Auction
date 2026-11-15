package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface UserWalletClientPort {

    WalletEscrowResult debitBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);

    WalletEscrowResult creditSeller(UUID sellerId, BigDecimal amount, String referenceId, String description);

    WalletEscrowResult refundBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);

    WalletDebitResult debitBuyerWallet(UUID buyerId, BigDecimal amount, UUID orderId, String orderNumber);

    record WalletDebitResult(
            String transactionId,
            BigDecimal availableBalance,
            String status
    ) {}
}
