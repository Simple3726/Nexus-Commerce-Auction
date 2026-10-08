CREATE SCHEMA IF NOT EXISTS fulfillment_svc;
SET search_path TO fulfillment_svc;

-- =====================================================================
-- fulfillment_svc :: V1__init
-- Cháº¡y báº±ng role fulfillment_app.
-- sku_id = product_variants.id (Catalog), order_id = Commerce, created_by_user_id = User
-- => uuid thÆ°á»ng, KHÃ”NG FK.
-- =====================================================================

create table warehouse (
  warehouse_id   uuid primary key default gen_random_uuid(),
  warehouse_code varchar(50)  not null,
  warehouse_name varchar(150) not null,
  address        text,
  province       varchar(100),
  district       varchar(100),
  status         varchar(20)  not null default 'ACTIVE',
  created_at     timestamptz  not null default now(),
  updated_at     timestamptz  not null default now(),
  constraint uq_warehouse_code unique (warehouse_code)
);

create table inventory (
  inventory_id         uuid primary key default gen_random_uuid(),
  sku_id               uuid not null,
  warehouse_id         uuid not null references warehouse(warehouse_id),
  quantity_on_hand     int  not null default 0,
  quantity_reserved    int  not null default 0,
  quantity_unavailable int  not null default 0,
  quantity_available   int  generated always as
                       (quantity_on_hand - quantity_reserved - quantity_unavailable) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint uq_inventory_sku_wh unique (sku_id, warehouse_id),
  constraint ck_inventory_on_hand     check (quantity_on_hand     >= 0),
  constraint ck_inventory_reserved    check (quantity_reserved    >= 0),
  constraint ck_inventory_unavailable check (quantity_unavailable >= 0),
  -- khÃ´ng bao giá» cho phÃ©p bÃ¡n vÆ°á»£t tá»“n
  constraint ck_inventory_available   check (quantity_on_hand - quantity_reserved - quantity_unavailable >= 0)
);
create index ix_inventory_warehouse on inventory (warehouse_id);

create table inventory_reservation (
  reservation_id  uuid primary key default gen_random_uuid(),
  sku_id          uuid not null,
  warehouse_id    uuid not null references warehouse(warehouse_id),
  quantity        int  not null,
  reference_type  varchar(30) not null,                     -- CHECKOUT | AUCTION | ORDER
  reference_id    uuid        not null,
  idempotency_key varchar(100) not null,
  status          varchar(20) not null default 'ACTIVE',
  expires_at      timestamptz,
  released_at     timestamptz,
  committed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint uq_reservation_idempotency unique (idempotency_key),
  constraint ck_reservation_qty    check (quantity > 0),
  constraint ck_reservation_status check (status in ('ACTIVE','COMMITTED','RELEASED','EXPIRED'))
);
create index ix_reservation_reference on inventory_reservation (reference_type, reference_id);
create index ix_reservation_sku_wh    on inventory_reservation (sku_id, warehouse_id);
-- job nháº£ hÃ ng giá»¯ chá»— háº¿t háº¡n (InventoryReservationExpired)
create index ix_reservation_expiry on inventory_reservation (expires_at) where status = 'ACTIVE';

create table stock_movement (
  movement_id     uuid primary key default gen_random_uuid(),
  sku_id          uuid not null,
  warehouse_id    uuid not null references warehouse(warehouse_id),
  movement_type   varchar(30) not null,
  quantity        int         not null,
  quantity_before int         not null,
  quantity_after  int         not null,
  reference_type  varchar(30),
  reference_id    uuid,
  idempotency_key varchar(100) not null,
  created_by_user_id uuid,
  note            text,
  created_at      timestamptz not null default now(),
  constraint uq_stock_movement_idempotency unique (idempotency_key)
);
create index ix_stock_movement_sku  on stock_movement (sku_id, warehouse_id, created_at desc);
create index ix_stock_movement_ref  on stock_movement (reference_type, reference_id);

create table stock_allocation (
  allocation_id  uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references inventory_reservation(reservation_id),
  order_id       uuid not null,
  sku_id         uuid not null,
  warehouse_id   uuid not null references warehouse(warehouse_id),
  quantity       int  not null,
  status         varchar(20) not null default 'ALLOCATED',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  released_at    timestamptz,
  constraint ck_allocation_qty check (quantity > 0)
);
create index ix_allocation_order       on stock_allocation (order_id);
create index ix_allocation_reservation on stock_allocation (reservation_id);
create index ix_allocation_warehouse   on stock_allocation (warehouse_id);

create table carrier (
  carrier_id   uuid primary key default gen_random_uuid(),
  carrier_code varchar(50)  not null,
  carrier_name varchar(150) not null,
  status       varchar(20)  not null default 'ACTIVE',
  created_at   timestamptz  not null default now(),
  updated_at   timestamptz  not null default now(),
  constraint uq_carrier_code unique (carrier_code)
);

create table carrier_service (
  carrier_service_id uuid primary key default gen_random_uuid(),
  carrier_id         uuid not null references carrier(carrier_id),
  service_code       varchar(50)  not null,
  service_name       varchar(150) not null,
  status             varchar(20)  not null default 'ACTIVE',
  created_at         timestamptz  not null default now(),
  updated_at         timestamptz  not null default now(),
  constraint uq_carrier_service unique (carrier_id, service_code)
);

create table shipment (
  shipment_id           uuid primary key default gen_random_uuid(),
  order_id              uuid not null,                       -- Commerce (khÃ´ng FK)
  warehouse_id          uuid not null references warehouse(warehouse_id),
  carrier_id            uuid not null references carrier(carrier_id),
  carrier_service_id    uuid not null references carrier_service(carrier_service_id),
  shipment_code         varchar(50)  not null,
  tracking_number       varchar(100),
  shipment_status       varchar(30)  not null default 'CREATED',
  shipping_fee          numeric(19,2),
  receiver_name         varchar(150) not null,
  receiver_phone        varchar(20),
  shipping_address      text         not null,
  estimated_delivery_at timestamptz,
  shipped_at            timestamptz,
  delivered_at          timestamptz,
  idempotency_key       varchar(100) not null,
  version               int          not null default 0,     -- optimistic lock
  created_at            timestamptz  not null default now(),
  updated_at            timestamptz  not null default now(),
  constraint uq_shipment_code        unique (shipment_code),
  constraint uq_shipment_idempotency unique (idempotency_key)
);
create index ix_shipment_order  on shipment (order_id);
create index ix_shipment_status on shipment (shipment_status);
create index ix_shipment_carrier on shipment (carrier_id);
create index ix_shipment_warehouse on shipment (warehouse_id);
create unique index ux_shipment_tracking on shipment (carrier_id, tracking_number)
  where tracking_number is not null;

create table shipment_item (
  shipment_item_id uuid primary key default gen_random_uuid(),
  shipment_id      uuid not null references shipment(shipment_id) on delete cascade,
  sku_id           uuid not null,
  quantity         int  not null,
  weight_grams     numeric(12,2),
  length_cm        numeric(10,2),
  width_cm         numeric(10,2),
  height_cm        numeric(10,2),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint uq_shipment_item_sku unique (shipment_id, sku_id),
  constraint ck_shipment_item_qty check (quantity > 0)
);

create table shipment_tracking (
  tracking_id       uuid primary key default gen_random_uuid(),
  shipment_id       uuid not null references shipment(shipment_id) on delete cascade,
  external_event_id varchar(100) not null,
  external_status   varchar(50)  not null,
  internal_status   varchar(30)  not null,
  location          varchar(255),
  description       text,
  occurred_at       timestamptz  not null,
  created_at        timestamptz  not null default now(),
  -- carrier gá»i callback láº·p khÃ´ng táº¡o báº£n ghi trÃ¹ng
  constraint uq_tracking_external_event unique (shipment_id, external_event_id)
);
create index ix_tracking_shipment_time on shipment_tracking (shipment_id, occurred_at desc);

create table carrier_performance (
  performance_id        uuid primary key default gen_random_uuid(),
  carrier_id            uuid not null references carrier(carrier_id),
  shipment_id           uuid not null references shipment(shipment_id),
  delivery_success      boolean not null,
  delivery_time_minutes int,
  created_at            timestamptz not null default now(),
  constraint uq_carrier_perf_shipment unique (shipment_id)
);
create index ix_carrier_perf_carrier on carrier_performance (carrier_id, created_at desc);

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

