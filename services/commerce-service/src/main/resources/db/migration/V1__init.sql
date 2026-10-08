CREATE SCHEMA IF NOT EXISTS commerce_svc;
SET search_path TO commerce_svc;

-- =====================================================================
-- commerce_svc :: V1__init
-- Cháº¡y báº±ng role commerce_app.
-- user_id, product_id, sku_id, seller_id, auction_id lÃ  uuid tham chiáº¿u service
-- khÃ¡c (KHÃ”NG FK). Dá»¯ liá»‡u hiá»ƒn thá»‹ lÆ°u dáº¡ng snapshot (order_item, checkout_item).
-- Tiá»n tá»‡: numeric(19,2), currency char(3).
-- =====================================================================

-- ---------- HÃ m dÃ¹ng chung ----------
create or replace function prevent_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'Báº£ng % lÃ  immutable, khÃ´ng Ä‘Æ°á»£c UPDATE/DELETE', tg_table_name;
end $$;

-- ---------- Coupon ----------
create table coupon (
  coupon_id        uuid primary key default gen_random_uuid(),
  code             varchar(50)   not null,
  discount_type    varchar(10)   not null,
  discount_value   numeric(19,2) not null,
  max_discount     numeric(19,2),
  min_order_amount numeric(19,2),
  usage_limit      int,
  used_count       int           not null default 0,
  starts_at        timestamptz,
  ends_at          timestamptz,
  status           varchar(20)   not null default 'ACTIVE',
  created_at       timestamptz   not null default now(),
  updated_at       timestamptz   not null default now(),
  constraint uq_coupon_code unique (code),
  constraint ck_coupon_type  check (discount_type in ('PERCENT','FIXED')),
  constraint ck_coupon_value check (discount_value > 0
                                    and (discount_type <> 'PERCENT' or discount_value <= 100)),
  constraint ck_coupon_used  check (used_count >= 0 and (usage_limit is null or used_count <= usage_limit))
);

-- ---------- Cart ----------
create table cart (
  cart_id           uuid primary key default gen_random_uuid(),
  user_id           uuid,                                  -- null vá»›i khÃ¡ch vÃ£ng lai
  guest_token       varchar(100),
  status            varchar(20)   not null default 'ACTIVE',
  expires_at        timestamptz,
  currency          char(3)       not null default 'VND',
  subtotal          numeric(19,2) not null default 0,
  tax_amount        numeric(19,2) not null default 0,
  discount_amount   numeric(19,2) not null default 0,
  shipping_fee      numeric(19,2) not null default 0,      -- chá»‰ Æ°á»›c tÃ­nh
  total_amount      numeric(19,2) not null default 0,
  merged_into_cart_id uuid references cart(cart_id),
  created_at        timestamptz   not null default now(),
  updated_at        timestamptz   not null default now(),
  constraint ck_cart_status check (status in ('ACTIVE','CHECKOUT','CONVERTED','EXPIRED','MERGED','ABANDONED')),
  constraint ck_cart_owner  check (user_id is not null or guest_token is not null)
);
-- SRS: tá»‘i Ä‘a 1 cart ACTIVE má»—i user
create unique index ux_cart_one_active_per_user  on cart (user_id)     where status = 'ACTIVE' and user_id is not null;
create unique index ux_cart_one_active_per_guest on cart (guest_token) where status = 'ACTIVE' and guest_token is not null;
create index ix_cart_expires on cart (expires_at) where status = 'ACTIVE';

create table cart_item (
  cart_item_id uuid primary key default gen_random_uuid(),
  cart_id      uuid not null references cart(cart_id) on delete cascade,
  product_id   uuid not null,
  sku_id       uuid not null,
  seller_id    uuid not null,
  quantity     int           not null,
  unit_price   numeric(19,2) not null,
  subtotal     numeric(19,2) not null,
  created_at   timestamptz   not null default now(),
  updated_at   timestamptz   not null default now(),
  constraint uq_cart_item_sku unique (cart_id, sku_id),
  constraint ck_cart_item_qty check (quantity > 0)
);

-- ---------- Checkout ----------
create table checkout (
  checkout_id               uuid primary key default gen_random_uuid(),
  cart_id                   uuid not null references cart(cart_id),
  user_id                   uuid not null,
  coupon_id                 uuid references coupon(coupon_id),
  idempotency_key           varchar(100) not null,
  status                    varchar(20)  not null default 'STARTED',
  expires_at                timestamptz,
  currency                  char(3)      not null default 'VND',
  subtotal                  numeric(19,2) not null default 0,
  tax_amount                numeric(19,2) not null default 0,
  discount_amount           numeric(19,2) not null default 0,
  shipping_fee              numeric(19,2) not null default 0,
  total_amount              numeric(19,2) not null default 0,
  shipping_address          jsonb,                          -- snapshot gá»“m tÃªn/SÄT ngÆ°á»i nháº­n
  payment_method            varchar(30),
  carrier_code              varchar(50),
  carrier_service_code      varchar(50),
  estimated_delivery_at     timestamptz,
  inventory_reservation_ref varchar(100),                   -- tham chiáº¿u Fulfillment (khÃ´ng FK)
  created_at                timestamptz  not null default now(),
  updated_at                timestamptz  not null default now(),
  constraint uq_checkout_idempotency unique (idempotency_key),
  constraint ck_checkout_status check (status in ('STARTED','CONFIRMED','COMPLETED','EXPIRED','CANCELLED','FAILED'))
);
create unique index ux_checkout_one_open_per_cart on checkout (cart_id) where status in ('STARTED','CONFIRMED');
create index ix_checkout_user on checkout (user_id, created_at desc);
create index ix_checkout_expires on checkout (expires_at) where status = 'STARTED';

create table checkout_item (
  checkout_item_id uuid primary key default gen_random_uuid(),
  checkout_id      uuid not null references checkout(checkout_id) on delete cascade,
  product_id       uuid not null,
  sku_id           uuid not null,
  seller_id        uuid not null,
  product_name     varchar(255) not null,
  sku_code         varchar(100),
  variant_name     varchar(255),
  quantity         int           not null,
  unit_price       numeric(19,2) not null,
  subtotal         numeric(19,2) not null,
  constraint uq_checkout_item_sku unique (checkout_id, sku_id),
  constraint ck_checkout_item_qty check (quantity > 0)
);

-- ---------- Orders ----------
create table orders (
  order_id            uuid primary key default gen_random_uuid(),
  order_number        varchar(50)  not null,
  idempotency_key     varchar(100) not null,
  source              varchar(10)  not null,                -- CART | AUCTION
  checkout_id         uuid references checkout(checkout_id),-- null vá»›i Ä‘Æ¡n AUCTION
  user_id             uuid not null,                        -- ngÆ°á»i mua
  auction_id          uuid,                                 -- Auction service (khÃ´ng FK)
  status              varchar(30)  not null default 'PENDING_PAYMENT',
  currency            char(3)      not null default 'VND',
  subtotal            numeric(19,2) not null default 0,
  tax_amount          numeric(19,2) not null default 0,
  discount_amount     numeric(19,2) not null default 0,
  shipping_fee        numeric(19,2) not null default 0,
  total_amount        numeric(19,2) not null default 0,
  shipping_address    jsonb,
  payment_deadline_at timestamptz,                          -- Ä‘Æ¡n AUCTION
  paid_at             timestamptz,
  cancelled_at        timestamptz,
  cancel_reason       text,
  completed_at        timestamptz,
  version             int          not null default 0,      -- optimistic lock
  created_at          timestamptz  not null default now(),
  updated_at          timestamptz  not null default now(),
  constraint uq_orders_number      unique (order_number),
  constraint uq_orders_idempotency unique (idempotency_key),
  constraint ck_orders_source check (source in ('CART','AUCTION')),
  constraint ck_orders_source_ref check (
        (source = 'CART'    and checkout_id is not null)
     or (source = 'AUCTION' and auction_id  is not null)
  )
);
-- má»—i checkout / má»—i auction chá»‰ sinh Ä‘Ãºng má»™t order (settlement xá»­ lÃ½ Ä‘Ãºng má»™t láº§n)
create unique index ux_orders_checkout on orders (checkout_id) where checkout_id is not null;
create unique index ux_orders_auction  on orders (auction_id)  where auction_id  is not null;
create index ix_orders_user   on orders (user_id, created_at desc);
create index ix_orders_status on orders (status, created_at desc);
create index ix_orders_auction_deadline on orders (payment_deadline_at)
  where source = 'AUCTION' and status = 'PENDING_PAYMENT';

create table order_item (
  order_item_id     uuid primary key default gen_random_uuid(),
  order_id          uuid not null references orders(order_id) on delete cascade,
  product_id        uuid not null,
  sku_id            uuid not null,
  seller_id         uuid not null,
  product_name      varchar(255) not null,                  -- snapshot
  sku_code          varchar(100),
  variant_name      varchar(255),
  product_image_url text,
  quantity          int           not null,
  unit_price        numeric(19,2) not null,
  discount_amount   numeric(19,2) not null default 0,
  subtotal          numeric(19,2) not null,
  created_at        timestamptz   not null default now(),
  updated_at        timestamptz   not null default now(),
  constraint uq_order_item_sku unique (order_id, sku_id),
  constraint ck_order_item_qty check (quantity > 0)
);
create index ix_order_item_seller on order_item (seller_id);   -- seller xem Ä‘Æ¡n cá»§a mÃ¬nh
create index ix_order_item_sku    on order_item (sku_id);

create table order_discount (
  order_discount_id uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(order_id) on delete cascade,
  coupon_id  uuid not null references coupon(coupon_id),
  code       varchar(50)   not null,
  amount     numeric(19,2) not null,
  created_at timestamptz   not null default now(),
  constraint uq_order_discount unique (order_id, coupon_id)
);
create index ix_order_discount_coupon on order_discount (coupon_id);

create table order_status_history (                          -- immutable
  history_id uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(order_id),
  old_status varchar(30),
  new_status varchar(30) not null,
  changed_by uuid,                                           -- User service, nullable (há»‡ thá»‘ng)
  changed_at timestamptz not null default now(),
  note       text
);
create index ix_order_status_history_order on order_status_history (order_id, changed_at);
create trigger trg_order_status_history_immutable
  before update or delete on order_status_history
  for each row execute function prevent_mutation();

-- ---------- Invoice ----------
create table invoice (
  invoice_id     uuid primary key default gen_random_uuid(),
  order_id       uuid not null references orders(order_id),
  invoice_number varchar(50)  not null,
  amount         numeric(19,2) not null,
  currency       char(3)       not null default 'VND',
  tax_amount     numeric(19,2) not null default 0,
  billing_info   jsonb,
  status         varchar(10)   not null default 'DRAFT',
  document_url   text,
  issued_at      timestamptz,
  created_at     timestamptz   not null default now(),
  updated_at     timestamptz   not null default now(),
  constraint uq_invoice_order  unique (order_id),
  constraint uq_invoice_number unique (invoice_number),
  constraint ck_invoice_status check (status in ('DRAFT','ISSUED','VOIDED'))
);

-- ---------- Payment ----------
create table payment (
  payment_id            uuid primary key default gen_random_uuid(),
  order_id              uuid not null references orders(order_id),
  provider              varchar(30)  not null,
  method                varchar(30),
  attempt_no            int          not null default 1,
  status                varchar(20)  not null default 'PENDING',
  amount                numeric(19,2) not null,
  currency              char(3)       not null default 'VND',
  provider_ref          varchar(100),
  idempotency_key       varchar(100) not null,
  expires_at            timestamptz,
  paid_at               timestamptz,
  failure_code          varchar(50),
  failure_reason        text,
  reconciliation_status varchar(20),
  created_at            timestamptz  not null default now(),
  updated_at            timestamptz  not null default now(),
  constraint uq_payment_idempotency unique (idempotency_key),
  constraint uq_payment_attempt     unique (order_id, attempt_no),
  constraint uq_payment_with_order  unique (payment_id, order_id),   -- phá»¥c vá»¥ FK composite cá»§a refund
  constraint ck_payment_attempt check (attempt_no between 1 and 3),
  constraint ck_payment_status  check (status in ('PENDING','SUCCEEDED','FAILED','EXPIRED','CANCELLED')),
  constraint ck_payment_amount  check (amount > 0)
);
create unique index ux_payment_provider_ref on payment (provider, provider_ref) where provider_ref is not null;
create index ix_payment_pending_expiry on payment (expires_at) where status = 'PENDING';

create table payment_callback (
  callback_id       uuid primary key default gen_random_uuid(),
  payment_id        uuid references payment(payment_id),     -- nullable: callback cÃ³ thá»ƒ Ä‘áº¿n trÆ°á»›c khi match
  provider          varchar(30)  not null,
  provider_event_id varchar(100) not null,
  event_type        varchar(50),
  payload           jsonb,                                   -- chá»‰ lÆ°u dá»¯ liá»‡u Ä‘Ã£ che (masked)
  received_at       timestamptz  not null default now(),
  processed_at      timestamptz,
  process_error     text,
  -- chá»‘ng xá»­ lÃ½ trÃ¹ng callback tá»« cá»•ng thanh toÃ¡n
  constraint uq_payment_callback_event unique (provider, provider_event_id)
);
create index ix_payment_callback_payment on payment_callback (payment_id);
create index ix_payment_callback_unprocessed on payment_callback (received_at) where processed_at is null;

-- ---------- Refund ----------
create table refund (
  refund_id       uuid primary key default gen_random_uuid(),
  payment_id      uuid not null,
  order_id        uuid not null,
  amount          numeric(19,2) not null,
  currency        char(3)       not null default 'VND',
  reason          text,
  status          varchar(20)   not null default 'PENDING',
  provider_ref    varchar(100),
  idempotency_key varchar(100)  not null,
  requested_by    uuid,                                      -- User service
  completed_at    timestamptz,
  created_at      timestamptz   not null default now(),
  updated_at      timestamptz   not null default now(),
  constraint uq_refund_idempotency unique (idempotency_key),
  constraint ck_refund_amount check (amount > 0),
  -- composite FK: refund.order_id pháº£i khá»›p payment.order_id
  constraint fk_refund_payment_order foreign key (payment_id, order_id)
    references payment (payment_id, order_id)
);
create index ix_refund_payment on refund (payment_id);
create index ix_refund_order   on refund (order_id);

-- Tá»•ng refund (khÃ´ng tÃ­nh FAILED) <= payment.amount
create or replace function check_refund_total() returns trigger
language plpgsql as $$
declare
  v_paid numeric(19,2);
  v_sum  numeric(19,2);
begin
  select amount into v_paid from payment where payment_id = new.payment_id for update;
  select coalesce(sum(amount), 0) into v_sum
    from refund
   where payment_id = new.payment_id
     and status <> 'FAILED'
     and refund_id <> new.refund_id;
  if v_sum + new.amount > v_paid then
    raise exception 'Tá»•ng refund (%) vÆ°á»£t sá»‘ tiá»n payment (%) cá»§a payment %',
      v_sum + new.amount, v_paid, new.payment_id;
  end if;
  return new;
end $$;

create trigger trg_refund_total
  before insert or update of amount, status on refund
  for each row when (new.status <> 'FAILED')
  execute function check_refund_total();

-- ---------- Audit (immutable) ----------
create table audit_log (
  audit_id    uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  actor_type  varchar(20)  not null,
  action      varchar(100) not null,
  entity_type varchar(50)  not null,
  entity_id   uuid,
  old_value   jsonb,
  new_value   jsonb,
  trace_id    varchar(64),
  created_at  timestamptz  not null default now()
);
create index ix_audit_log_entity on audit_log (entity_type, entity_id, created_at desc);
create index ix_audit_log_actor  on audit_log (actor_id, created_at desc);
create trigger trg_audit_log_immutable
  before update or delete on audit_log
  for each row execute function prevent_mutation();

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

