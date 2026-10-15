-- Category scope transition. Existing categories remain explicitly unclassified
-- until an approved business mapping assigns GLOBAL or STORE ownership.
SET search_path TO catalog_svc, public;

ALTER TABLE categories
    ADD COLUMN scope VARCHAR(10),
    ADD COLUMN seller_id UUID;

ALTER TABLE categories
    ADD CONSTRAINT ck_categories_scope_context
    CHECK (
        (scope IS NULL AND seller_id IS NULL)
        OR (scope = 'GLOBAL' AND seller_id IS NULL)
        OR (scope = 'STORE' AND seller_id IS NOT NULL)
    );

CREATE TABLE category_legacy_scope_backlog (
    category_id UUID PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The backlog is a migration-time snapshot. It permits only pre-existing
-- unclassified rows to remain without a context; newly created Categories must
-- always be GLOBAL or STORE.
INSERT INTO category_legacy_scope_backlog (category_id)
SELECT id
FROM categories
WHERE scope IS NULL
  AND seller_id IS NULL
ON CONFLICT (category_id) DO NOTHING;

CREATE OR REPLACE FUNCTION enforce_category_scope_context()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    parent_scope VARCHAR(10);
    parent_seller_id UUID;
BEGIN
    IF NEW.scope IS NULL THEN
        IF NEW.seller_id IS NOT NULL
           OR NOT EXISTS (
               SELECT 1
               FROM catalog_svc.category_legacy_scope_backlog backlog
               WHERE backlog.category_id = NEW.id
           ) THEN
            RAISE EXCEPTION 'A new category must have a GLOBAL or STORE context';
        END IF;
    ELSIF NEW.scope = 'GLOBAL' THEN
        IF NEW.seller_id IS NOT NULL THEN
            RAISE EXCEPTION 'GLOBAL category must not have seller_id';
        END IF;
    ELSIF NEW.scope = 'STORE' THEN
        IF NEW.seller_id IS NULL THEN
            RAISE EXCEPTION 'STORE category must have seller_id';
        END IF;
    ELSE
        RAISE EXCEPTION 'Unsupported category scope: %', NEW.scope;
    END IF;

    IF NEW.parent_id IS NOT NULL THEN
        SELECT parent.scope, parent.seller_id
        INTO parent_scope, parent_seller_id
        FROM catalog_svc.categories parent
        WHERE parent.id = NEW.parent_id;

        IF FOUND AND NOT (
            (NEW.scope IS NULL AND parent_scope IS NULL)
            OR (
                NEW.scope IS NOT NULL
                AND NEW.scope = parent_scope
                AND NEW.seller_id IS NOT DISTINCT FROM parent_seller_id
            )
        ) THEN
            RAISE EXCEPTION 'Parent and child categories must have the same context';
        END IF;
    END IF;

    -- A context change of a parent cannot leave a direct child in another
    -- context. This constraint trigger can be deferred for an approved,
    -- atomic legacy-tree backfill.
    IF EXISTS (
        SELECT 1
        FROM catalog_svc.categories child
        WHERE child.parent_id = NEW.id
          AND NOT (
              (NEW.scope IS NULL AND child.scope IS NULL)
              OR (
                  NEW.scope IS NOT NULL
                  AND NEW.scope = child.scope
                  AND NEW.seller_id IS NOT DISTINCT FROM child.seller_id
              )
          )
    ) THEN
        RAISE EXCEPTION 'Parent and child categories must have the same context';
    END IF;

    IF NEW.scope IS NOT NULL THEN
        DELETE FROM catalog_svc.category_legacy_scope_backlog
        WHERE category_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_categories_scope_context
AFTER INSERT OR UPDATE OF parent_id, scope, seller_id ON categories
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION enforce_category_scope_context();

CREATE INDEX ix_categories_public_context_parent_name
    ON categories (scope, seller_id, parent_id, name, id)
    WHERE deleted_at IS NULL
      AND status = 'ACTIVE'
      AND scope IS NOT NULL;
