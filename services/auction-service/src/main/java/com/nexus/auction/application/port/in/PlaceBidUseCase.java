package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;

public interface PlaceBidUseCase {
    BidResult placeBid(PlaceBidCommand command);
}
