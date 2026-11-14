-- =====================================================================
-- 2026-11-12_narrow_cross_schema_grants.sql
-- Thu hẹp quyền truy cập chéo giữa các service xuống mức tối thiểu (Least Privilege).
-- Thu hồi các quyền cấp bừa bãi trước đó (đặc biệt bảo vệ user_svc.users có password_hash).
-- =====================================================================

DO $$
DECLARE
  s1 text;
  s2 text;
  schemas text[] := ARRAY['user_svc', 'catalog_svc', 'auction_svc', 'commerce_svc', 'fulfillment_svc', 'notification_svc'];
  roles text[]   := ARRAY['user_app', 'catalog_app', 'auction_app', 'commerce_app', 'fulfillment_app', 'notification_app'];
BEGIN
  -- 1. Thu hồi mọi quyền cấp bừa bãi giữa các service
  FOREACH s1 IN ARRAY schemas
  LOOP
    FOREACH s2 IN ARRAY roles
    LOOP
      -- Nếu role không phải chủ của schema
      IF s2 <> replace(s1, '_svc', '_app') THEN
        -- Thu hồi quyền trên schema và các object bên trong
        EXECUTE format('REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA %I FROM %I', s1, s2);
        EXECUTE format('REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA %I FROM %I', s1, s2);
        EXECUTE format('REVOKE USAGE ON SCHEMA %I FROM %I', s1, s2);
      END IF;
    END LOOP;
  END LOOP;

  -- 2. Xóa default privileges đã cấp chéo trước đó
  FOR s1 IN SELECT unnest(ARRAY['user', 'catalog', 'auction', 'commerce', 'fulfillment', 'notification'])
  LOOP
    FOR s2 IN SELECT unnest(ARRAY['user', 'catalog', 'auction', 'commerce', 'fulfillment', 'notification'])
    LOOP
      IF s1 <> s2 THEN
        BEGIN
          EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', s1 || '_app', s1 || '_svc', s2 || '_app');
          EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', s1 || '_app', s1 || '_svc', s2 || '_app');
        EXCEPTION WHEN OTHERS THEN
          -- Ignore if privilege was not altered
        END;
      END IF;
    END LOOP;
  END LOOP;

  -- 3. CẤP QUYỀN TỐI THIỂU CHO fulfillment_app (Least Privilege)
  -- fulfillment_app chỉ cần đọc một số bảng catalog và commerce_svc.order_item cho quản lý tồn kho / seller dashboard.
  -- TUYỆT ĐỐI KHÔNG cấp quyền vào user_svc (chứa password_hash).
  
  -- Catalog: đọc products, product_variants, categories, product_images
  EXECUTE 'GRANT USAGE ON SCHEMA catalog_svc TO fulfillment_app';
  EXECUTE 'GRANT SELECT ON catalog_svc.products TO fulfillment_app';
  EXECUTE 'GRANT SELECT ON catalog_svc.product_variants TO fulfillment_app';
  EXECUTE 'GRANT SELECT ON catalog_svc.categories TO fulfillment_app';
  EXECUTE 'GRANT SELECT ON catalog_svc.product_images TO fulfillment_app';

  -- Commerce: đọc order_item
  EXECUTE 'GRANT USAGE ON SCHEMA commerce_svc TO fulfillment_app';
  EXECUTE 'GRANT SELECT ON commerce_svc.order_item TO fulfillment_app';

END $$;
