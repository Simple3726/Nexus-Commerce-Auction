package com.nexus.notification.chat.infrastructure.client;

import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RestItemSnapshotClientAdapterTest {

    @Mock
    private RestCatalogSnapshotClientAdapter catalogClient;

    @Mock
    private RestAuctionSnapshotClientAdapter auctionClient;

    @InjectMocks
    private RestItemSnapshotClientAdapter itemSnapshotClient;

    @Test
    void delegatesProductAndAuctionSnapshotLookups() {
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        ProductSnapshot expectedProduct = new ProductSnapshot(
                productId, variantId, sellerId, "Product", null, BigDecimal.TEN,
                "VND", "ACTIVE", "Default", "SKU-1", "ACTIVE", List.of());
        AuctionSnapshot expectedAuction = new AuctionSnapshot(
                auctionId, productId, variantId, sellerId, "Auction Lot", null,
                BigDecimal.TEN, BigDecimal.ONE, null, "ACTIVE", "PUBLIC", null, null);

        when(catalogClient.fetchProductSnapshot(productId, variantId)).thenReturn(expectedProduct);
        when(auctionClient.fetchAuctionSnapshot(auctionId)).thenReturn(expectedAuction);

        assertThat(itemSnapshotClient.fetchProductSnapshot(productId, variantId)).isEqualTo(expectedProduct);
        assertThat(itemSnapshotClient.fetchAuctionSnapshot(auctionId)).isEqualTo(expectedAuction);

        verify(catalogClient).fetchProductSnapshot(productId, variantId);
        verify(auctionClient).fetchAuctionSnapshot(auctionId);
    }
}
