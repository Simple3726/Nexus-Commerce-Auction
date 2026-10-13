SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V2__create_outbox_table
-- Outbox Event table for Transactional Outbox Pattern (ADR-0001, SRS 2.8)
-- =====================================================================

CREATE TABLE IF NOT EXISTS outbox_event (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type     VARCHAR(100) NOT NULL,
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id   UUID         NOT NULL,
    payload        JSONB        NOT NULL,
    trace_id       VARCHAR(64),
    retry_count    INT          NOT NULL DEFAULT 0,
    last_error     TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ix_outbox_pending ON outbox_event (created_at) WHERE published_at IS NULL;
