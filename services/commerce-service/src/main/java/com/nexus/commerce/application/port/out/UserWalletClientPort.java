package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface UserWalletClientPort {

    WalletEscrowResult debitBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);

    WalletEscrowResult creditSeller(UUID sellerId, BigDecimal amount, String referenceId, String description);

    WalletEscrowResult refundBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description);
}
