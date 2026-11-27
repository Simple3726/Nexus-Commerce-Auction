package com.nexus.auction.interfaces.rest;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.service.AuctionInboxEventService;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@ExtendWith(MockitoExtension.class)
class InternalAuctionEventControllerTest {

    private static final String TOKEN = "internal-secret-token";

    @Mock
    private AuctionInboxEventService inboxEventService;

    @Mock
    private AuctionDepositRepository depositRepository;

    @Mock
    private AuctionRepository auctionRepository;

    private InternalAuctionEventController controller;

    @BeforeEach
    void setUp() {
        controller = new InternalAuctionEventController(inboxEventService, TOKEN, depositRepository, auctionRepository);
    }

    @Test
    @DisplayName("checkAuctionReferences returns 401 when token is missing or invalid")
    void checkAuctionReferences_unauthorized() {
        ResponseEntity<Map<String, Object>> missing = controller.checkAuctionReferences(null, UUID.randomUUID(), null);
        assertEquals(HttpStatus.UNAUTHORIZED, missing.getStatusCode());

        ResponseEntity<Map<String, Object>> wrong = controller.checkAuctionReferences("wrong-token", UUID.randomUUID(), null);
        assertEquals(HttpStatus.UNAUTHORIZED, wrong.getStatusCode());
        verifyNoInteractions(auctionRepository);
    }

    @Test
    @DisplayName("checkAuctionReferences returns 400 when both productId and skuId are omitted")
    void checkAuctionReferences_badRequestWhenEmpty() {
        ResponseEntity<Map<String, Object>> res = controller.checkAuctionReferences(TOKEN, null, null);
        assertEquals(HttpStatus.BAD_REQUEST, res.getStatusCode());
        verifyNoInteractions(auctionRepository);
    }

    @Test
    @DisplayName("checkAuctionReferences returns counts for productId and skuId")
    void checkAuctionReferences_returnsCounts() {
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        when(auctionRepository.countAuctionsByProductId(productId)).thenReturn(2L);
        when(auctionRepository.countOpenAuctionsByProductId(productId)).thenReturn(1L);

        ResponseEntity<Map<String, Object>> byProduct = controller.checkAuctionReferences(TOKEN, productId, null);
        assertEquals(HttpStatus.OK, byProduct.getStatusCode());
        assertNotNull(byProduct.getBody());
        assertEquals(true, byProduct.getBody().get("hasAnyAuction"));
        assertEquals(true, byProduct.getBody().get("hasOpenAuction"));
        assertEquals(2L, byProduct.getBody().get("totalAuctionCount"));
        assertEquals(1L, byProduct.getBody().get("openAuctionCount"));

        when(auctionRepository.countAuctionsBySkuId(skuId)).thenReturn(0L);
        when(auctionRepository.countOpenAuctionsBySkuId(skuId)).thenReturn(0L);

        ResponseEntity<Map<String, Object>> bySku = controller.checkAuctionReferences(TOKEN, null, skuId);
        assertEquals(HttpStatus.OK, bySku.getStatusCode());
        assertNotNull(bySku.getBody());
        assertEquals(false, bySku.getBody().get("hasAnyAuction"));
        assertEquals(false, bySku.getBody().get("hasOpenAuction"));
        assertEquals(0L, bySku.getBody().get("totalAuctionCount"));
    }
}
