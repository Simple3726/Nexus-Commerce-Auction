-- =====================================================================
-- 00_local_override.sql
-- Script khởi tạo Postgres LOCAL cho dev.
-- Chạy tự động khi container postgres khởi động lần đầu.
-- Mật khẩu role local: local_<service>_pw  (KHÔNG dùng cho production/Supabase)
-- =====================================================================

-- 1) Extensions
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS citext   WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm  WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- 2) Schema + Role cho từng service (y hệt Supabase, chỉ đổi mật khẩu)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('user',         'local_user_pw',         15),
      ('catalog',      'local_catalog_pw',      15),
      ('auction',      'local_auction_pw',      25),
      ('commerce',     'local_commerce_pw',     25),
      ('fulfillment',  'local_fulfillment_pw',  15),
      ('notification', 'local_notification_pw', 15)
    ) AS t(svc, pwd, conn_limit)
  LOOP
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', r.svc || '_svc');

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r.svc || '_app') THEN
      EXECUTE format(
        'CREATE ROLE %I LOGIN CREATEDB NOINHERIT CONNECTION LIMIT %s PASSWORD %L',
        r.svc || '_app', r.conn_limit, r.pwd);
    ELSE
      EXECUTE format('ALTER ROLE %I CREATEDB', r.svc || '_app');
    END IF;

    -- postgres cần là member để ALTER SCHEMA ... OWNER
    EXECUTE format('GRANT %I TO postgres', r.svc || '_app');
    -- role sở hữu schema => Flyway chạy DDL thoải mái
    EXECUTE format('ALTER SCHEMA %I OWNER TO %I', r.svc || '_svc', r.svc || '_app');
    -- Dùng được uuid-ossp, citext, pg_trgm
    EXECUTE format('GRANT USAGE ON SCHEMA extensions TO %I', r.svc || '_app');
    -- search_path mặc định
    EXECUTE format('ALTER ROLE %I SET search_path = %I, extensions, public',
                   r.svc || '_app', r.svc || '_svc');
  END LOOP;
END $$;

-- 3) Role service KHÔNG tự tạo object trong public
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 4) Cấp quyền chéo giữa các service (fulfillment_app cần SELECT/UPDATE catalog_svc cho SellerInventoryService)
DO $$
DECLARE
  s1 text;
  s2 text;
BEGIN
  FOR s1 IN SELECT unnest(ARRAY['user', 'catalog', 'auction', 'commerce', 'fulfillment', 'notification'])
  LOOP
    FOR s2 IN SELECT unnest(ARRAY['user', 'catalog', 'auction', 'commerce', 'fulfillment', 'notification'])
    LOOP
      IF s1 <> s2 THEN
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', s1 || '_svc', s2 || '_app');
        EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO %I', s1 || '_svc', s2 || '_app');
        EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO %I', s1 || '_svc', s2 || '_app');
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I GRANT SELECT ON TABLES TO %I', s1 || '_app', s1 || '_svc', s2 || '_app');
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I GRANT USAGE, SELECT ON SEQUENCES TO %I', s1 || '_app', s1 || '_svc', s2 || '_app');
      END IF;
    END LOOP;
  END LOOP;

  -- fulfillment_app cần thêm quyền UPDATE trên catalog_svc để đồng bộ tồn kho sản phẩm (sync stock_quantity)
  EXECUTE 'GRANT UPDATE ON ALL TABLES IN SCHEMA catalog_svc TO fulfillment_app';
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE catalog_app IN SCHEMA catalog_svc GRANT UPDATE ON TABLES TO fulfillment_app';
END $$;
