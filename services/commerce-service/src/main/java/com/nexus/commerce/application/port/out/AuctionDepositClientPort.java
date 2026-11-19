package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface AuctionDepositClientPort {

    BigDecimal getHeldDepositAmount(UUID auctionId, UUID buyerId);
}
