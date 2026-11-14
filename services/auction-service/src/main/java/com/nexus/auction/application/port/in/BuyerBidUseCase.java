package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.domain.model.BidStatus;
import java.util.UUID;

public interface BuyerBidUseCase {

    PageResponse<BidHistoryItemResponse> getAuctionBidHistory(
            UUID auctionId,
            UUID viewerId,
            boolean isAdmin,
            String sortBy,
            int page,
            int size
    );

    PageResponse<UserBidItemResponse> getUserBids(
            UUID bidderId,
            BidStatus status,
            int page,
            int size
    );
}

