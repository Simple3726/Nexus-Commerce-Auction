CREATE SCHEMA IF NOT EXISTS catalog_svc;
SET search_path TO catalog_svc;

-- =====================================================================
-- catalog_svc :: V1__init
-- Cháº¡y báº±ng role catalog_app.
-- seller_id lÃ  uuid tham chiáº¿u User service (KHÃ”NG FK).
-- product_variants.id chÃ­nh lÃ  "sku_id" mÃ  Auction/Commerce/Fulfillment dÃ¹ng.
-- =====================================================================

create table categories (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid references categories(id),
  name       varchar(150) not null,
  level      int          not null,
  status     varchar(20)  not null default 'ACTIVE',
  created_at timestamptz  not null default now(),
  updated_at timestamptz  not null default now(),
  deleted_at timestamptz,
  created_by uuid,                                   -- Ä‘Ã£ sá»­a: uuid (ERD cÅ© ghi timestamptz)
  updated_by uuid,
  constraint ck_categories_level  check (level >= 1),
  constraint ck_categories_status check (status in ('ACTIVE','INACTIVE')),
  constraint ck_categories_not_self_parent check (parent_id is null or parent_id <> id)
);
create index ix_categories_parent on categories (parent_id);

create table category_attributes (
  id             uuid primary key default gen_random_uuid(),
  category_id    uuid not null references categories(id),
  code           varchar(50)  not null,
  name           varchar(100) not null,
  scope          varchar(20)  not null,
  data_type      varchar(20)  not null,
  allowed_values jsonb,
  unit           varchar(20),
  is_required    boolean      not null default false,
  created_at     timestamptz  not null default now(),
  updated_at     timestamptz  not null default now(),
  constraint ck_cat_attr_scope     check (scope in ('PRODUCT','VARIANT')),
  constraint ck_cat_attr_data_type check (data_type in ('TEXT','NUMBER','SELECT')),
  constraint uq_cat_attr_code unique (category_id, code)
);

create table products (
  id                 uuid primary key default gen_random_uuid(),
  category_id        uuid not null references categories(id),
  seller_id          uuid not null,                  -- User service (khÃ´ng FK)
  name               varchar(255)   not null,
  description        text,
  condition          varchar(20)    not null,
  display_price      numeric(19,2)  not null,        -- giÃ¡ tháº¥p nháº¥t cá»§a cÃ¡c variant
  currency           varchar(3)     not null default 'VND',
  is_auction_enabled boolean        not null default false,
  status             varchar(20)    not null default 'DRAFT',
  version            bigint         not null default 0,   -- optimistic lock
  created_at         timestamptz    not null default now(),
  updated_at         timestamptz    not null default now(),
  deleted_at         timestamptz,
  created_by         uuid,
  updated_by         uuid,
  constraint ck_products_condition check (condition in ('NEW','LIKE_NEW','USED')),
  constraint ck_products_status    check (status in ('DRAFT','ACTIVE','INACTIVE')),
  constraint ck_products_price     check (display_price >= 0)
);
create index ix_products_category on products (category_id) where deleted_at is null;
create index ix_products_seller   on products (seller_id)   where deleted_at is null;
create index ix_products_status   on products (status)      where deleted_at is null;
create index ix_products_name_trgm on products using gin (name extensions.gin_trgm_ops);

create table product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  image_url  text not null,
  is_primary boolean not null default false,
  sort_order int     not null default 0,
  created_at timestamptz not null default now(),
  -- MAX_PRODUCT_IMAGES = 5 (SRS) => sort_order 0..4
  constraint ck_product_images_sort check (sort_order between 0 and 4),
  constraint uq_product_images_sort unique (product_id, sort_order)
);
create unique index ux_product_images_primary on product_images (product_id) where is_primary;

create table product_variants (
  id           uuid primary key default gen_random_uuid(),   -- = sku_id
  product_id   uuid not null references products(id),
  sku          varchar(100)  not null,
  variant_name varchar(255)  not null,
  price        numeric(19,2) not null,
  status       varchar(20)   not null default 'ACTIVE',
  created_at   timestamptz   not null default now(),
  updated_at   timestamptz   not null default now(),
  deleted_at   timestamptz,
  constraint uq_variants_sku unique (sku),
  constraint ck_variants_status check (status in ('ACTIVE','INACTIVE')),
  constraint ck_variants_price  check (price >= 0)
);
create index ix_variants_product on product_variants (product_id) where deleted_at is null;

create table product_attribute_values (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references products(id) on delete cascade,
  attribute_id uuid not null references category_attributes(id),
  value        text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint uq_product_attr unique (product_id, attribute_id)
);
create index ix_product_attr_attribute on product_attribute_values (attribute_id);

create table variant_attribute_values (
  id           uuid primary key default gen_random_uuid(),
  variant_id   uuid not null references product_variants(id) on delete cascade,
  attribute_id uuid not null references category_attributes(id),
  value        varchar(255) not null,
  created_at   timestamptz  not null default now(),
  constraint uq_variant_attr unique (variant_id, attribute_id)
);
create index ix_variant_attr_attribute on variant_attribute_values (attribute_id);

-- =====================================================================
-- Outbox / Inbox (chuáº©n chung cho cáº£ 6 service)
-- =====================================================================
create table outbox_event (
  id             uuid primary key default gen_random_uuid(),  -- chÃ­nh lÃ  event_id
  event_type     varchar(100) not null,
  aggregate_type varchar(100) not null,
  aggregate_id   uuid         not null,
  payload        jsonb        not null,
  trace_id       varchar(64),
  retry_count    int          not null default 0,
  last_error     text,
  created_at     timestamptz  not null default now(),
  published_at   timestamptz
);
-- Relay: select ... where published_at is null order by created_at limit 100 for update skip locked
create index ix_outbox_pending on outbox_event (created_at) where published_at is null;

create table inbox_event (
  event_id       uuid primary key,                            -- unique = chá»‘ng xá»­ lÃ½ trÃ¹ng
  event_type     varchar(100) not null,
  source_service varchar(50)  not null,
  payload        jsonb        not null,
  trace_id       varchar(64),
  status         varchar(20)  not null default 'RECEIVED',
  retry_count    int          not null default 0,
  last_error     text,
  received_at    timestamptz  not null default now(),
  processed_at   timestamptz,
  constraint ck_inbox_status check (status in ('RECEIVED','PROCESSED','FAILED'))
);
create index ix_inbox_unprocessed on inbox_event (received_at) where status <> 'PROCESSED';

