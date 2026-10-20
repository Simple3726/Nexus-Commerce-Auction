package com.nexus.auction.worker;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Đọc outbox_events PENDING -> gọi REST của Notification Service / đẩy Redis queue -> mark SENT (có retry). */
@Component
public class OutboxRelayJob {
    private static final Logger log = LoggerFactory.getLogger(OutboxRelayJob.class);

    @Scheduled(fixedDelayString = "${nexus.worker.outbox-relay-ms:1000}")
    public void relay() {
        // TODO: SELECT ... WHERE status='PENDING' ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED
        log.trace("outbox relay tick");
    }
}
