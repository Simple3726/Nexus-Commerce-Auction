package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import java.util.UUID;

public interface BuyerAuctionUseCase {

    PageResponse<BuyerAuctionSummaryResponse> listDiscoveryAuctions(
            String statusFilter,
            String keyword,
            String sortBy,
            UUID viewerId,
            boolean isAdmin,
            int page,
            int size
    );

    BuyerAuctionDetailResponse getAuctionDetail(UUID auctionId, UUID viewerId, boolean isAdmin);

    BuyerAuctionDetailResponse getAuctionDetailBySlug(String slug, UUID viewerId, boolean isAdmin);

    AuctionSettlementResponse getAuctionSettlement(UUID auctionId, UUID viewerId, boolean isAdmin);
}

