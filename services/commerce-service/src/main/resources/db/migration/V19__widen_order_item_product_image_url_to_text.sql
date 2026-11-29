SET search_path TO commerce_svc;

ALTER TABLE commerce_svc.order_item
    ALTER COLUMN product_image_url TYPE TEXT;
