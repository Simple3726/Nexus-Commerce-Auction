package com.nexus.fulfillment.infrastructure.worker;

import com.nexus.fulfillment.application.service.InventoryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InventoryReservationExpiryWorkerTest {

    @Mock
    private InventoryService inventoryService;

    @Test
    @DisplayName("scanAndReleaseExpiredReservations: invokes releaseExpiredReservations on inventoryService")
    void scanAndReleaseExpiredReservations_success() {
        InventoryReservationExpiryWorker worker = new InventoryReservationExpiryWorker(inventoryService, 100);
        when(inventoryService.releaseExpiredReservations(100)).thenReturn(3);

        worker.scanAndReleaseExpiredReservations();

        verify(inventoryService).releaseExpiredReservations(100);
    }
}

