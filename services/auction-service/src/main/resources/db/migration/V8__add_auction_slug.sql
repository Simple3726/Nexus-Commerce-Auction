-- =====================================================================
-- auction_svc :: V8__add_auction_slug
-- Add unique SEO slug column on auctions and backfill all existing rows.
-- =====================================================================

SET search_path TO auction_svc;

ALTER TABLE auctions
  ADD COLUMN IF NOT EXISTS slug VARCHAR(200);

DO $$
DECLARE
  rec RECORD;
  v_raw TEXT;
  v_base TEXT;
  v_candidate TEXT;
  v_suffix INT;
  v_max_prefix INT;
  v_src CONSTANT TEXT := 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ';
  v_dst CONSTANT TEXT := 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydaaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';
BEGIN
  FOR rec IN
    SELECT id, product_name_snapshot
    FROM auctions
    WHERE slug IS NULL OR btrim(slug) = ''
    ORDER BY created_at ASC, id ASC
  LOOP
    v_raw := normalize(coalesce(rec.product_name_snapshot, ''), NFC);
    v_base := translate(v_raw, v_src, v_dst);
    v_base := lower(v_base);
    v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
    v_base := trim(both '-' from v_base);

    IF length(v_base) > 165 THEN
      v_base := regexp_replace(left(v_base, 165), '-+$', '');
    END IF;

    IF v_base IS NULL OR v_base = '' THEN
      v_base := 'auction-' || left(replace(rec.id::text, '-', ''), 8);
    END IF;

    v_candidate := v_base;
    v_suffix := 2;

    WHILE EXISTS (
      SELECT 1 FROM auctions WHERE slug = v_candidate AND id <> rec.id
    ) LOOP
      v_max_prefix := greatest(1, 180 - length(v_suffix::text) - 1);
      v_candidate := regexp_replace(left(v_base, v_max_prefix), '-+$', '') || '-' || v_suffix::text;
      v_suffix := v_suffix + 1;
    END LOOP;

    UPDATE auctions
    SET slug = v_candidate
    WHERE id = rec.id;
  END LOOP;
END $$;

ALTER TABLE auctions
  ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_auctions_slug ON auctions (slug);

CREATE OR REPLACE FUNCTION auction_svc.fn_auctions_ensure_slug()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.slug IS NULL OR btrim(NEW.slug) = '' THEN
    NEW.slug := 'auction-' || left(replace(coalesce(NEW.id, gen_random_uuid())::text, '-', ''), 8);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auctions_ensure_slug ON auctions;
CREATE TRIGGER trg_auctions_ensure_slug
  BEFORE INSERT ON auctions
  FOR EACH ROW
  EXECUTE FUNCTION auction_svc.fn_auctions_ensure_slug();
