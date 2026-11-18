package com.nexus.notification.chat.infrastructure.client;

import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Unified ItemSnapshotClientPort adapter delegating to dedicated Catalog and Auction REST adapters.
 */
@Component
public class RestItemSnapshotClientAdapter implements ItemSnapshotClientPort {

    private final RestCatalogSnapshotClientAdapter catalogClient;
    private final RestAuctionSnapshotClientAdapter auctionClient;

    public RestItemSnapshotClientAdapter(
            RestCatalogSnapshotClientAdapter catalogClient,
            RestAuctionSnapshotClientAdapter auctionClient
    ) {
        this.catalogClient = catalogClient;
        this.auctionClient = auctionClient;
    }

    @Override
    public ProductSnapshot fetchProductSnapshot(UUID productId, UUID variantId) {
        return catalogClient.fetchProductSnapshot(productId, variantId);
    }

    @Override
    public AuctionSnapshot fetchAuctionSnapshot(UUID auctionId) {
        return auctionClient.fetchAuctionSnapshot(auctionId);
    }
}
