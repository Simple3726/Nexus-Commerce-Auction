package com.nexus.auction.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface WalletBalancePort {

    WalletBalanceSnapshot getBuyerBalance(UUID userId);

    record WalletBalanceSnapshot(
            BigDecimal balance,
            BigDecimal holdBalance,
            BigDecimal availableBalance,
            String status
    ) {
        public boolean isActive() {
            return status == null || "ACTIVE".equalsIgnoreCase(status);
        }
    }
}
