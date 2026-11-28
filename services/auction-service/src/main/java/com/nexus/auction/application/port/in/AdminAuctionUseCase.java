package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.AdminAuctionSummaryDto;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.util.UUID;
import org.springframework.data.domain.Pageable;

public interface AdminAuctionUseCase {

    PageResponse<AuctionResponse> listAdminAuctions(
            AuctionStatus status,
            UUID sellerId,
            VisibilityType visibility,
            String keyword,
            Pageable pageable
    );

    AdminAuctionSummaryDto getAdminAuctionStats(
            UUID sellerId,
            VisibilityType visibility,
            String keyword
    );

    AuctionResponse forceCancelAuction(UUID adminId, UUID auctionId, String reason);
}
