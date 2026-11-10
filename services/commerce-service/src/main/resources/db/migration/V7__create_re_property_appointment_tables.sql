SET search_path TO commerce_svc;

-- =====================================================================
-- commerce_svc :: V7__create_re_property_appointment_tables
-- Feature 2: Buyer Property Appointment Management (Catalog as Property Master)
-- =====================================================================

-- 1. Configured viewing time slots per property (populated by Property/Agent schedule configuration)
CREATE TABLE IF NOT EXISTS re_property_viewing_slot (
    slot_id     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id VARCHAR(50) NOT NULL,
    time_slot   VARCHAR(30) NOT NULL,
    start_time  TIME        NOT NULL,
    end_time    TIME        NOT NULL,
    is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_re_viewing_slot_property_time UNIQUE (property_id, time_slot),
    CONSTRAINT ck_re_viewing_slot_time_order CHECK (start_time < end_time)
);

CREATE INDEX IF NOT EXISTS ix_re_viewing_slot_property
    ON re_property_viewing_slot (property_id, is_active, start_time ASC);

-- 2. Buyer property viewing appointments
CREATE TABLE IF NOT EXISTS re_property_appointment (
    appointment_id    VARCHAR(50)  PRIMARY KEY,
    buyer_id          UUID         NOT NULL,
    property_id       VARCHAR(50)  NOT NULL,
    property_title    VARCHAR(255) NOT NULL,
    agent_id          UUID,
    agent_name        VARCHAR(255),
    agent_phone       VARCHAR(50),
    scheduled_date    DATE         NOT NULL,
    time_slot         VARCHAR(30)  NOT NULL,
    visit_type        VARCHAR(30)  NOT NULL,
    note              TEXT,
    status            VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    reschedule_reason TEXT,
    rescheduled_at    TIMESTAMPTZ,
    cancel_reason     TEXT,
    cancelled_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Prevent double-booking of the same (property_id, scheduled_date, time_slot) across non-cancelled appointments
CREATE UNIQUE INDEX IF NOT EXISTS uq_re_appointment_active_slot
    ON re_property_appointment (property_id, scheduled_date, time_slot)
    WHERE status <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS ix_re_appointment_buyer
    ON re_property_appointment (buyer_id, scheduled_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_re_appointment_buyer_status
    ON re_property_appointment (buyer_id, status, scheduled_date DESC);

CREATE INDEX IF NOT EXISTS ix_re_appointment_property_date
    ON re_property_appointment (property_id, scheduled_date);
