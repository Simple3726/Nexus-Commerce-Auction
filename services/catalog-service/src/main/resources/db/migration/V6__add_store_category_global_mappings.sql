-- STORE-to-GLOBAL Category mapping current state and immutable audit snapshots.
-- Existing V1-V5 Categories intentionally remain unmapped until an approved
-- remediation or a new STORE Category creation workflow supplies a target.
SET search_path TO catalog_svc, public;

CREATE TABLE store_category_mapping_legacy_backlog (
    store_category_id UUID PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE,
    detected_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Preserve pre-V6 STORE Categories without inferring a GLOBAL target.
INSERT INTO store_category_mapping_legacy_backlog (store_category_id)
SELECT id
FROM categories
WHERE scope = 'STORE'
ON CONFLICT (store_category_id) DO NOTHING;

CREATE TABLE store_category_global_mappings (
    store_category_id  UUID PRIMARY KEY REFERENCES categories(id) ON DELETE RESTRICT,
    global_category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    status             VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    requested_by       UUID NOT NULL,
    requested_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_reason     TEXT,
    reviewed_by        UUID,
    reviewed_at        TIMESTAMPTZ,
    review_reason      TEXT,
    version            BIGINT NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_store_category_global_mappings_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    CONSTRAINT ck_store_category_global_mappings_review_metadata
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
    CONSTRAINT ck_store_category_global_mappings_review_after_request
        CHECK (reviewed_at IS NULL OR reviewed_at >= requested_at),
    CONSTRAINT ck_store_category_global_mappings_version
        CHECK (version >= 0)
);

CREATE INDEX ix_store_category_global_mappings_global_status_store
    ON store_category_global_mappings (global_category_id, status, store_category_id);

CREATE TABLE store_category_global_mapping_audit (
    audit_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_category_id  UUID NOT NULL,
    global_category_id UUID NOT NULL,
    status             VARCHAR(10) NOT NULL,
    event_type         VARCHAR(10) NOT NULL,
    requested_by       UUID NOT NULL,
    requested_at       TIMESTAMPTZ NOT NULL,
    request_reason     TEXT,
    reviewed_by        UUID,
    reviewed_at        TIMESTAMPTZ,
    review_reason      TEXT,
    version            BIGINT NOT NULL,
    changed_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_store_category_global_mapping_audit_event_type
        CHECK (event_type IN ('INSERT', 'UPDATE', 'DELETE')),
    CONSTRAINT ck_store_category_global_mapping_audit_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE INDEX ix_store_category_global_mapping_audit_store_changed
    ON store_category_global_mapping_audit (store_category_id, changed_at, audit_id);

CREATE INDEX ix_store_category_global_mapping_audit_global_changed
    ON store_category_global_mapping_audit (global_category_id, changed_at, audit_id);

-- A valid lineage has one context from a level-one root to the selected node.
-- The existing V1 level constraint remains the single database depth policy.
CREATE OR REPLACE FUNCTION category_lineage_matches_context(
    category_to_validate UUID,
    expected_scope VARCHAR,
    expected_seller_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    WITH RECURSIVE lineage (id, parent_id, level, scope, seller_id, path, has_cycle, is_valid) AS (
        SELECT c.id,
               c.parent_id,
               c.level,
               c.scope,
               c.seller_id,
               ARRAY[c.id]::uuid[],
               FALSE,
               c.scope = expected_scope
                   AND c.seller_id IS NOT DISTINCT FROM expected_seller_id
        FROM catalog_svc.categories c
        WHERE c.id = category_to_validate
        UNION ALL
        SELECT parent.id,
               parent.parent_id,
               parent.level,
               parent.scope,
               parent.seller_id,
               lineage.path || parent.id,
               parent.id = ANY(lineage.path),
               lineage.is_valid
                   AND parent.scope = expected_scope
                   AND parent.seller_id IS NOT DISTINCT FROM expected_seller_id
                   AND parent.level = lineage.level - 1
        FROM lineage
        JOIN catalog_svc.categories parent ON parent.id = lineage.parent_id
        WHERE lineage.parent_id IS NOT NULL
          AND NOT lineage.has_cycle
    )
    SELECT EXISTS (
        SELECT 1
        FROM lineage
        WHERE parent_id IS NULL
          AND level = 1
          AND is_valid
          AND NOT has_cycle
    )
    AND NOT EXISTS (SELECT 1 FROM lineage WHERE has_cycle);
$$;

CREATE OR REPLACE FUNCTION global_category_is_same_or_descendant(
    descendant_category_id UUID,
    ancestor_category_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    WITH RECURSIVE global_lineage (id, parent_id, path, has_cycle) AS (
        SELECT c.id,
               c.parent_id,
               ARRAY[c.id]::uuid[],
               FALSE
        FROM catalog_svc.categories c
        WHERE c.id = descendant_category_id
          AND c.scope = 'GLOBAL'
          AND c.seller_id IS NULL
        UNION ALL
        SELECT parent.id,
               parent.parent_id,
               global_lineage.path || parent.id,
               parent.id = ANY(global_lineage.path)
        FROM global_lineage
        JOIN catalog_svc.categories parent ON parent.id = global_lineage.parent_id
        WHERE global_lineage.parent_id IS NOT NULL
          AND parent.scope = 'GLOBAL'
          AND parent.seller_id IS NULL
          AND NOT global_lineage.has_cycle
    )
    SELECT EXISTS (
        SELECT 1
        FROM global_lineage
        WHERE id = ancestor_category_id
          AND NOT has_cycle
    )
    AND NOT EXISTS (SELECT 1 FROM global_lineage WHERE has_cycle);
$$;

CREATE OR REPLACE FUNCTION enforce_store_category_global_mapping_row(
    mapping_store_category_id UUID,
    mapping_global_category_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    source_parent_id UUID;
    source_seller_id UUID;
    parent_global_category_id UUID;
    child_mapping RECORD;
BEGIN
    -- All structural mapping writes use one transaction-scoped lock. This
    -- serializes parent/child target changes without relying on application order.
    PERFORM pg_advisory_xact_lock(hashtext('catalog_svc.store_category_global_mapping_invariants'));

    SELECT c.parent_id, c.seller_id
    INTO source_parent_id, source_seller_id
    FROM catalog_svc.categories c
    WHERE c.id = mapping_store_category_id
      AND c.scope = 'STORE';

    IF NOT FOUND
       OR source_seller_id IS NULL
       OR NOT catalog_svc.category_lineage_matches_context(mapping_store_category_id, 'STORE', source_seller_id) THEN
        RAISE EXCEPTION 'Mapping source must be a valid STORE Category lineage';
    END IF;

    IF NOT catalog_svc.category_lineage_matches_context(mapping_global_category_id, 'GLOBAL', NULL) THEN
        RAISE EXCEPTION 'Mapping target must be a valid GLOBAL Category lineage';
    END IF;

    IF source_parent_id IS NOT NULL THEN
        SELECT mapping.global_category_id
        INTO parent_global_category_id
        FROM catalog_svc.store_category_global_mappings mapping
        WHERE mapping.store_category_id = source_parent_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'STORE Category parent must have a current GLOBAL mapping';
        END IF;

        IF NOT catalog_svc.global_category_is_same_or_descendant(
                mapping_global_category_id,
                parent_global_category_id
        ) THEN
            RAISE EXCEPTION 'STORE child mapping must target its parent GLOBAL Category or a descendant';
        END IF;
    END IF;

    FOR child_mapping IN
        SELECT child_mapping_row.store_category_id, child_mapping_row.global_category_id
        FROM catalog_svc.store_category_global_mappings child_mapping_row
        JOIN catalog_svc.categories child_category
          ON child_category.id = child_mapping_row.store_category_id
        WHERE child_category.parent_id = mapping_store_category_id
    LOOP
        IF NOT catalog_svc.global_category_is_same_or_descendant(
                child_mapping.global_category_id,
                mapping_global_category_id
        ) THEN
            RAISE EXCEPTION 'STORE child mapping must target its parent GLOBAL Category or a descendant';
        END IF;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_all_store_category_global_mapping_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    mapping_row RECORD;
    unmapped_store_category_id UUID;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('catalog_svc.store_category_global_mapping_invariants'));

    FOR mapping_row IN
        SELECT store_category_id, global_category_id
        FROM catalog_svc.store_category_global_mappings
    LOOP
        PERFORM catalog_svc.enforce_store_category_global_mapping_row(
            mapping_row.store_category_id,
            mapping_row.global_category_id
        );
    END LOOP;

    SELECT c.id
    INTO unmapped_store_category_id
    FROM catalog_svc.categories c
    WHERE c.scope = 'STORE'
      AND NOT EXISTS (
          SELECT 1
          FROM catalog_svc.store_category_global_mappings mapping
          WHERE mapping.store_category_id = c.id
      )
      AND NOT EXISTS (
          SELECT 1
          FROM catalog_svc.store_category_mapping_legacy_backlog legacy
          WHERE legacy.store_category_id = c.id
      )
    LIMIT 1;

    IF FOUND THEN
        RAISE EXCEPTION 'A new STORE Category must have one current GLOBAL mapping';
    END IF;

    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION clear_store_category_mapping_legacy_backlog()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    DELETE FROM catalog_svc.store_category_mapping_legacy_backlog
    WHERE store_category_id = NEW.store_category_id;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION audit_store_category_global_mapping()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        INSERT INTO catalog_svc.store_category_global_mapping_audit (
            store_category_id, global_category_id, status, event_type,
            requested_by, requested_at, request_reason,
            reviewed_by, reviewed_at, review_reason, version
        ) VALUES (
            OLD.store_category_id, OLD.global_category_id, OLD.status, TG_OP,
            OLD.requested_by, OLD.requested_at, OLD.request_reason,
            OLD.reviewed_by, OLD.reviewed_at, OLD.review_reason, OLD.version
        );
        RETURN OLD;
    END IF;

    INSERT INTO catalog_svc.store_category_global_mapping_audit (
        store_category_id, global_category_id, status, event_type,
        requested_by, requested_at, request_reason,
        reviewed_by, reviewed_at, review_reason, version
    ) VALUES (
        NEW.store_category_id, NEW.global_category_id, NEW.status, TG_OP,
        NEW.requested_by, NEW.requested_at, NEW.request_reason,
        NEW.reviewed_by, NEW.reviewed_at, NEW.review_reason, NEW.version
    );
    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_store_category_global_mapping_invariants
AFTER INSERT OR UPDATE OR DELETE ON store_category_global_mappings
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION enforce_all_store_category_global_mapping_invariants();

CREATE CONSTRAINT TRIGGER trg_categories_store_global_mapping_invariants
AFTER INSERT OR UPDATE OR DELETE ON categories
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION enforce_all_store_category_global_mapping_invariants();

CREATE TRIGGER trg_store_category_global_mapping_clear_legacy_backlog
AFTER INSERT ON store_category_global_mappings
FOR EACH ROW
EXECUTE FUNCTION clear_store_category_mapping_legacy_backlog();

CREATE TRIGGER trg_store_category_global_mapping_audit
AFTER INSERT OR UPDATE OR DELETE ON store_category_global_mappings
FOR EACH ROW
EXECUTE FUNCTION audit_store_category_global_mapping();
