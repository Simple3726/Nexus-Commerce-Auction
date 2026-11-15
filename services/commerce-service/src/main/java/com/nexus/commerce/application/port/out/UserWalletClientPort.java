package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface UserWalletClientPort {

    WalletDebitResult debitBuyerWallet(UUID buyerId, BigDecimal amount, UUID orderId, String orderNumber);

    record WalletDebitResult(
            String transactionId,
            BigDecimal availableBalance,
            String status
    ) {}
}

