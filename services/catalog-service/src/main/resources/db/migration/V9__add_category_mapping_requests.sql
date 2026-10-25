-- =====================================================================
-- catalog-service :: V9__add_category_mapping_requests.sql
-- Mapping request history and current_request_id pointer for STORE mappings
-- =====================================================================

SET search_path TO catalog_svc, public;

-- 1. Create category_mapping_requests table
CREATE TABLE category_mapping_requests (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_category_id  UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    global_category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    status             VARCHAR(10) NOT NULL,
    requested_by       UUID NOT NULL,
    requested_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_reason     TEXT,
    reviewed_by        UUID,
    reviewed_at        TIMESTAMPTZ,
    review_reason      TEXT,
    version            BIGINT NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_category_mapping_requests_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    CONSTRAINT ck_category_mapping_requests_review_metadata
        CHECK (
            (status = 'PENDING'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
                AND review_reason IS NULL)
            OR
            (status IN ('APPROVED', 'REJECTED')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL)
        ),
    CONSTRAINT ck_category_mapping_requests_review_after_request
        CHECK (reviewed_at IS NULL OR reviewed_at >= requested_at),
    CONSTRAINT ck_category_mapping_requests_version
        CHECK (version >= 0),
    CONSTRAINT uq_category_mapping_requests_id_store
        UNIQUE (id, store_category_id)
);

-- Index to enforce at most one PENDING request per STORE category
CREATE UNIQUE INDEX uq_category_mapping_requests_store_pending
    ON category_mapping_requests (store_category_id)
    WHERE status = 'PENDING';

-- Performance indexes for category mapping request lookups and pagination
CREATE INDEX ix_category_mapping_requests_store_status_requested
    ON category_mapping_requests (store_category_id, status, requested_at DESC);

CREATE INDEX ix_category_mapping_requests_global_status
    ON category_mapping_requests (global_category_id, status);

CREATE INDEX ix_category_mapping_requests_status_requested
    ON category_mapping_requests (status, requested_at DESC);

-- 2. Add current_request_id column to store_category_global_mappings
ALTER TABLE store_category_global_mappings
    ADD COLUMN current_request_id UUID;

-- 3. Backfill existing mappings into category_mapping_requests and link current_request_id
WITH inserted_requests AS (
    INSERT INTO catalog_svc.category_mapping_requests (
        id,
        store_category_id,
        global_category_id,
        status,
        requested_by,
        requested_at,
        request_reason,
        reviewed_by,
        reviewed_at,
        review_reason,
        version,
        created_at,
        updated_at
    )
    SELECT
        gen_random_uuid(),
        m.store_category_id,
        m.global_category_id,
        m.status,
        m.requested_by,
        m.requested_at,
        m.request_reason,
        m.reviewed_by,
        m.reviewed_at,
        m.review_reason,
        m.version,
        m.created_at,
        m.updated_at
    FROM catalog_svc.store_category_global_mappings m
    WHERE m.current_request_id IS NULL
    RETURNING id, store_category_id
)
UPDATE catalog_svc.store_category_global_mappings m
SET current_request_id = ir.id
FROM inserted_requests ir
WHERE m.store_category_id = ir.store_category_id;

-- Drain deferred triggers so pending events do not block subsequent ALTER TABLE statements
SET CONSTRAINTS ALL IMMEDIATE;

-- 4. Enforce NOT NULL on current_request_id now that existing rows are backfilled
ALTER TABLE store_category_global_mappings
    ALTER COLUMN current_request_id SET NOT NULL;

-- 5. Foreign Key: ensure current_request_id belongs to the same store_category_id
ALTER TABLE store_category_global_mappings
    ADD CONSTRAINT fk_store_mapping_current_request
    FOREIGN KEY (current_request_id, store_category_id)
    REFERENCES category_mapping_requests (id, store_category_id)
    ON DELETE RESTRICT
    DEFERRABLE INITIALLY DEFERRED;

-- 6. Unique index on current_request_id so one request cannot be current for multiple mappings
CREATE UNIQUE INDEX uq_store_category_global_mappings_current_request
    ON store_category_global_mappings (current_request_id);

-- 7. Trigger to automatically generate CategoryMappingRequest if a mapping is inserted without current_request_id
CREATE OR REPLACE FUNCTION sync_store_category_mapping_current_request()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.current_request_id IS NULL THEN
        NEW.current_request_id := gen_random_uuid();
        INSERT INTO catalog_svc.category_mapping_requests (
            id,
            store_category_id,
            global_category_id,
            status,
            requested_by,
            requested_at,
            request_reason,
            reviewed_by,
            reviewed_at,
            review_reason,
            version,
            created_at,
            updated_at
        ) VALUES (
            NEW.current_request_id,
            NEW.store_category_id,
            NEW.global_category_id,
            NEW.status,
            NEW.requested_by,
            COALESCE(NEW.requested_at, CURRENT_TIMESTAMP),
            NEW.request_reason,
            NEW.reviewed_by,
            NEW.reviewed_at,
            NEW.review_reason,
            NEW.version,
            COALESCE(NEW.created_at, CURRENT_TIMESTAMP),
            COALESCE(NEW.updated_at, CURRENT_TIMESTAMP)
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_store_category_mapping_ensure_request
BEFORE INSERT ON store_category_global_mappings
FOR EACH ROW
EXECUTE FUNCTION sync_store_category_mapping_current_request();
