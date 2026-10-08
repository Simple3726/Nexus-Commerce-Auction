CREATE SCHEMA IF NOT EXISTS auction_svc;
SET search_path TO auction_svc;

-- =====================================================================
-- auction_svc :: V1__init
-- Cháº¡y báº±ng role auction_app.
-- product_id, sku_id, seller_id, bidder_id, winner_id, user_id lÃ  uuid tham chiáº¿u
-- service khÃ¡c (KHÃ”NG FK). sku_id = product_variants.id cá»§a Catalog.
-- Postgres lÃ  nguá»“n sá»± tháº­t cho giÃ¡ cao nháº¥t; Redis (náº¿u cÃ³) chá»‰ lÃ  cache.
-- =====================================================================

-- GiÃ¡ trá»‹ enum dá»±a theo SRS 3.5; thÃªm giÃ¡ trá»‹ sau nÃ y: alter type ... add value '...'
create type auction_status  as enum ('SCHEDULED','ACTIVE','ENDED','SETTLED','FAILED','CANCELLED');
create type bid_status      as enum ('ACCEPTED','OUTBID','WON','REJECTED');
create type visibility_type as enum ('PUBLIC','RESTRICTED');
create type payment_status  as enum ('PENDING','PAID','TIMEOUT','CANCELLED');

create table auctions (
  id                    uuid primary key default gen_random_uuid(),
  product_id            uuid not null,
  sku_id                uuid not null,
  seller_id             uuid not null,
  -- snapshot tá»« Catalog (cáº­p nháº­t qua event) Ä‘á»ƒ hiá»ƒn thá»‹ danh sÃ¡ch khÃ´ng cáº§n gá»i API
  product_name_snapshot varchar(255),
  image_url_snapshot    text,
  starting_price        numeric(19,2) not null,
  bid_increment         numeric(19,2) not null,
  visibility            visibility_type not null default 'PUBLIC',
  current_price         numeric(19,2) not null,
  highest_bidder_id     uuid,
  bid_count             int           not null default 0,
  start_time            timestamptz   not null,
  end_time              timestamptz   not null,
  original_end_time     timestamptz   not null,        -- anti-sniping: giá»¯ end_time gá»‘c
  extension_count       int           not null default 0,
  max_extensions        int,
  status                auction_status not null default 'SCHEDULED',
  cancelled_at          timestamptz,
  cancelled_by          uuid,
  cancel_reason         varchar(500),
  cancelled_by_admin    boolean,
  winner_id             uuid,
  final_price           numeric(19,2),
  settled_at            timestamptz,
  payment_deadline_at   timestamptz,
  payment_status        payment_status,
  version               int           not null default 0,   -- optimistic lock
  created_at            timestamptz   not null default now(),
  updated_at            timestamptz   not null default now(),
  constraint ck_auctions_starting_price check (starting_price >= 0),
  constraint ck_auctions_increment      check (bid_increment > 0),
  constraint ck_auctions_current_price  check (current_price >= starting_price),
  constraint ck_auctions_time_range     check (end_time > start_time),
  constraint ck_auctions_bid_count      check (bid_count >= 0),
  constraint ck_auctions_extensions     check (extension_count >= 0
                                               and (max_extensions is null or extension_count <= max_extensions))
);
-- SRS 3.5.1.1: má»—i sáº£n pháº©m chá»‰ cÃ³ má»™t Ä‘áº¥u giÃ¡ chÆ°a káº¿t thÃºc
create unique index ux_auctions_one_open_per_product on auctions (product_id)
  where status in ('SCHEDULED','ACTIVE');
-- job chuyá»ƒn tráº¡ng thÃ¡i / káº¿t thÃºc phiÃªn
create index ix_auctions_status_end   on auctions (status, end_time);
create index ix_auctions_status_start on auctions (status, start_time) where status = 'SCHEDULED';
create index ix_auctions_seller       on auctions (seller_id, status);
create index ix_auctions_winner       on auctions (winner_id) where winner_id is not null;
-- job pháº¡t quÃ¡ háº¡n thanh toÃ¡n
create index ix_auctions_payment_deadline on auctions (payment_deadline_at)
  where payment_status = 'PENDING';

create table bids (
  id              uuid primary key default gen_random_uuid(),
  auction_id      uuid not null references auctions(id),
  bidder_id       uuid not null,
  bid_amount      numeric(19,2) not null,
  bid_time        timestamptz   not null default now(),
  status          bid_status    not null default 'ACCEPTED',
  idempotency_key varchar(100)  not null,
  constraint ck_bids_amount check (bid_amount > 0),
  -- chá»‘ng Ä‘áº·t trÃ¹ng khi client retry
  constraint uq_bids_idempotency unique (auction_id, bidder_id, idempotency_key)
);
create index ix_bids_history on bids (auction_id, bid_amount desc, bid_time);
create index ix_bids_auction_time on bids (auction_id, bid_time desc);
create index ix_bids_bidder on bids (bidder_id, bid_time desc);

create table auction_allowed_bidders (
  auction_id uuid not null references auctions(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (auction_id, user_id)
);
create index ix_allowed_bidders_user on auction_allowed_bidders (user_id);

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

