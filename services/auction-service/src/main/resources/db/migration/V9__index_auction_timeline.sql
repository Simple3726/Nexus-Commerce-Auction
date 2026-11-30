CREATE INDEX ix_outbox_auction_timeline
    ON auction_svc.outbox_event (aggregate_id, created_at DESC, id DESC)
    WHERE UPPER(aggregate_type) = 'AUCTION';
