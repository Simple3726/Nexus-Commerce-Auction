package com.nexus.auction.worker;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Quét phiên hết hạn -> ENDED -> tạo settlement_records -> phát event cho Commerce (SCRUM-43). Dùng Redis distributed lock khi chạy nhiều instance. */
@Component
public class AuctionSettlementJob {
    @Scheduled(fixedDelayString = "${nexus.worker.settlement-ms:5000}")
    public void settleEndedAuctions() {
        // TODO
    }
}
