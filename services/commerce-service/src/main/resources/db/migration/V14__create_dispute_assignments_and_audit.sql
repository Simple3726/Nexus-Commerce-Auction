-- =====================================================================
-- commerce_svc :: V14__create_dispute_assignments_and_audit
-- Authoritative Admin/Moderator assignments for Disputes and append-only audit log.
-- No cross-schema foreign keys; no fake seed rows for legacy disputes.
-- =====================================================================
SET search_path TO commerce_svc, public;

CREATE TABLE IF NOT EXISTS dispute_assignments (
    assignment_id    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    dispute_id       UUID         NOT NULL REFERENCES dispute(dispute_id) ON DELETE CASCADE,
    admin_id         UUID         NOT NULL,
    assignment_role  VARCHAR(20)  NOT NULL DEFAULT 'ADMIN',
    status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    assigned_by      UUID         NOT NULL,
    assigned_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    revoked_by       UUID,
    revoked_at       TIMESTAMPTZ,
    revoke_reason    VARCHAR(255),
    version          BIGINT       NOT NULL DEFAULT 0,

    CONSTRAINT ck_dispute_assignment_role
        CHECK (assignment_role IN ('ADMIN', 'MODERATOR')),
    CONSTRAINT ck_dispute_assignment_status
        CHECK (status IN ('ACTIVE', 'REVOKED')),
    CONSTRAINT ck_dispute_assignment_no_self
        CHECK (admin_id <> assigned_by),
    CONSTRAINT ck_dispute_assignment_revoked_meta
        CHECK (status <> 'REVOKED' OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)),
    CONSTRAINT ck_dispute_assignment_version_non_negative
        CHECK (version >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dispute_assignment_active
    ON dispute_assignments (dispute_id, admin_id)
    WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_dispute_assignment_dispute_active
    ON dispute_assignments (dispute_id, assigned_at ASC, assignment_id ASC)
    WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_dispute_assignment_admin_active
    ON dispute_assignments (admin_id, dispute_id)
    WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS dispute_assignment_audit_logs (
    audit_id       UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id  UUID         NOT NULL REFERENCES dispute_assignments(assignment_id) ON DELETE CASCADE,
    dispute_id     UUID         NOT NULL REFERENCES dispute(dispute_id) ON DELETE CASCADE,
    admin_id       UUID         NOT NULL,
    action         VARCHAR(30)  NOT NULL,
    actor_id       UUID         NOT NULL,
    reason         VARCHAR(500),
    trace_id       VARCHAR(100),
    occurred_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_dispute_assignment_audit_action
        CHECK (action IN ('ASSIGNED', 'REASSIGNED', 'REVOKED'))
);

CREATE INDEX IF NOT EXISTS idx_dispute_assignment_audit_dispute_time
    ON dispute_assignment_audit_logs (dispute_id, occurred_at DESC);
