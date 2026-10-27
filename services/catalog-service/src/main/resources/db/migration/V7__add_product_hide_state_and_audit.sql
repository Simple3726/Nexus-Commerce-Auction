-- Product moderation Hide is deliberately separate from product lifecycle status
-- and soft deletion. The current state supports effective-visibility checks;
-- the append-only audit table retains every actual transition.

CREATE TABLE product_hide_states (
    product_id      UUID PRIMARY KEY REFERENCES products(id) ON DELETE RESTRICT,
    is_hidden       BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_by       UUID,
    hidden_at       TIMESTAMPTZ,
    hide_reason     TEXT,
    unhidden_by     UUID,
    unhidden_at     TIMESTAMPTZ,
    unhide_reason   TEXT,
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_product_hide_states_version CHECK (version >= 0),
    CONSTRAINT ck_product_hide_states_transition_metadata CHECK (
        (
            is_hidden
            AND hidden_by IS NOT NULL
            AND hidden_at IS NOT NULL
            AND hide_reason IS NOT NULL
            AND btrim(hide_reason) <> ''
            AND unhidden_by IS NULL
            AND unhidden_at IS NULL
            AND unhide_reason IS NULL
        )
        OR
        (
            NOT is_hidden
            AND hidden_by IS NOT NULL
            AND hidden_at IS NOT NULL
            AND hide_reason IS NOT NULL
            AND btrim(hide_reason) <> ''
            AND unhidden_by IS NOT NULL
            AND unhidden_at IS NOT NULL
            AND unhide_reason IS NOT NULL
            AND btrim(unhide_reason) <> ''
        )
    )
);

CREATE INDEX ix_product_hide_states_hidden_product
    ON product_hide_states (product_id)
    WHERE is_hidden;

CREATE TABLE product_hide_audit (
    audit_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    event_type      VARCHAR(10) NOT NULL,
    actor_id        UUID NOT NULL,
    reason          TEXT NOT NULL,
    occurred_at     TIMESTAMPTZ NOT NULL,
    state_version   BIGINT NOT NULL,
    CONSTRAINT ck_product_hide_audit_event_type CHECK (event_type IN ('HIDE', 'UNHIDE')),
    CONSTRAINT ck_product_hide_audit_reason CHECK (btrim(reason) <> ''),
    CONSTRAINT ck_product_hide_audit_version CHECK (state_version >= 0)
);

CREATE INDEX ix_product_hide_audit_product_occurred
    ON product_hide_audit (product_id, occurred_at, audit_id);

CREATE OR REPLACE FUNCTION audit_product_hide_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NOT NEW.is_hidden THEN
            RAISE EXCEPTION 'A Product Hide state must start with a HIDE transition';
        END IF;

        INSERT INTO catalog_svc.product_hide_audit (
            product_id, event_type, actor_id, reason, occurred_at, state_version
        ) VALUES (
            NEW.product_id, 'HIDE', NEW.hidden_by, NEW.hide_reason, NEW.hidden_at, NEW.version
        );
        RETURN NEW;
    END IF;

    IF NEW.is_hidden IS NOT DISTINCT FROM OLD.is_hidden THEN
        RETURN NEW;
    END IF;

    IF NEW.is_hidden THEN
        INSERT INTO catalog_svc.product_hide_audit (
            product_id, event_type, actor_id, reason, occurred_at, state_version
        ) VALUES (
            NEW.product_id, 'HIDE', NEW.hidden_by, NEW.hide_reason, NEW.hidden_at, NEW.version
        );
    ELSE
        INSERT INTO catalog_svc.product_hide_audit (
            product_id, event_type, actor_id, reason, occurred_at, state_version
        ) VALUES (
            NEW.product_id, 'UNHIDE', NEW.unhidden_by, NEW.unhide_reason, NEW.unhidden_at, NEW.version
        );
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_hide_state_audit
AFTER INSERT OR UPDATE OF is_hidden ON product_hide_states
FOR EACH ROW
EXECUTE FUNCTION audit_product_hide_transition();
