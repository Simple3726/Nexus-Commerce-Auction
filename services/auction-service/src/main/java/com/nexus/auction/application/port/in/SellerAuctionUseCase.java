package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.CreateSellerAuctionCommand;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.SellerDashboardDto;
import com.nexus.auction.application.dto.UpdateSellerAuctionCommand;
import com.nexus.auction.domain.model.AuctionStatus;
import java.util.UUID;
import org.springframework.data.domain.Pageable;

public interface SellerAuctionUseCase {

    AuctionResponse createAuction(UUID sellerId, CreateSellerAuctionCommand cmd);

    AuctionResponse updateAuction(UUID sellerId, UUID auctionId, UpdateSellerAuctionCommand cmd);

    AuctionResponse cancelAuction(UUID sellerId, UUID auctionId, String reason);

    PageResponse<AuctionResponse> listSellerAuctions(UUID sellerId, AuctionStatus status, String keyword, Pageable pageable);

    SellerDashboardDto getSellerDashboard(UUID sellerId);
}
