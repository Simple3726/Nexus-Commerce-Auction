CREATE TABLE auctions (
    id                UUID PRIMARY KEY,
    seller_id         UUID           NOT NULL,
    status            VARCHAR(20)    NOT NULL,
    starting_price    NUMERIC(18,2)  NOT NULL,
    bid_increment     NUMERIC(18,2)  NOT NULL,
    current_price     NUMERIC(18,2)  NOT NULL,
    highest_bidder_id UUID,
    start_time        TIMESTAMPTZ    NOT NULL,
    end_time          TIMESTAMPTZ    NOT NULL,
    version           BIGINT         NOT NULL DEFAULT 0
);
CREATE INDEX idx_auctions_status_end ON auctions (status, end_time);

CREATE TABLE bids (
    id               UUID PRIMARY KEY,
    auction_id       UUID           NOT NULL REFERENCES auctions(id),
    bidder_id        UUID           NOT NULL,
    amount           NUMERIC(18,2)  NOT NULL,
    idempotency_key  VARCHAR(100)   NOT NULL,
    placed_at        TIMESTAMPTZ    NOT NULL,
    CONSTRAINT uq_bid_idem UNIQUE (auction_id, idempotency_key)
);
CREATE INDEX idx_bids_auction_amount ON bids (auction_id, amount DESC);

-- Transactional outbox (không dùng RabbitMQ)
CREATE TABLE outbox_events (
    id             UUID PRIMARY KEY,
    aggregate_type VARCHAR(50)  NOT NULL,
    aggregate_id   VARCHAR(64)  NOT NULL,
    event_type     VARCHAR(100) NOT NULL,
    payload        JSONB        NOT NULL,
    status         VARCHAR(10)  NOT NULL DEFAULT 'PENDING',
    attempts       INT          NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_pending ON outbox_events (status, created_at);
