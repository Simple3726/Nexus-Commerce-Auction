CREATE SCHEMA IF NOT EXISTS notification_svc;
SET search_path TO notification_svc;

-- =====================================================================
-- notification_svc :: V1__init
-- Cháº¡y báº±ng role notification_app.
-- user_id lÃ  uuid tham chiáº¿u User service (KHÃ”NG FK).
-- source_event_id lÃ  event_id tá»« service khÃ¡c => uuid thÆ°á»ng, KHÃ”NG FK.
-- ÄÃ£ thÃªm inbox_event (service nháº­n nhiá»u event nháº¥t) vÃ  thay notification_outbox
-- báº±ng outbox_event theo chuáº©n chung (khÃ´ng FK trong outbox).
-- =====================================================================

create table device_token (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null,
  token        text not null,
  platform     varchar(20) not null,
  is_active    boolean     not null default true,
  last_used_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint uq_device_token unique (token),
  constraint ck_device_platform check (platform in ('ANDROID','IOS','WEB'))
);
create index ix_device_token_user on device_token (user_id) where is_active;

create table notification_preference (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null,
  notification_type varchar(50) not null,
  email_enabled     boolean not null default true,
  push_enabled      boolean not null default true,
  in_app_enabled    boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint uq_preference unique (user_id, notification_type)
);

create table notification (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  type            varchar(50)  not null,                    -- varchar (khÃ´ng FK), vd: OUTBID, AUCTION_WON
  title           varchar(255) not null,
  content         text,
  source_event_id uuid,                                     -- event nguá»“n (khÃ´ng FK)
  is_mandatory    boolean not null default false,           -- thÃ´ng bÃ¡o báº¯t buá»™c, bá» qua preference
  is_read         boolean not null default false,
  created_at      timestamptz not null default now(),
  read_at         timestamptz
);
-- chá»‘ng gá»­i trÃ¹ng khi nháº­n láº¡i cÃ¹ng má»™t event
create unique index ux_notification_dedup on notification (source_event_id, user_id, type)
  where source_event_id is not null;
create index ix_notification_user_time   on notification (user_id, created_at desc);
create index ix_notification_user_unread on notification (user_id) where not is_read;

create table notification_channel (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notification(id) on delete cascade,
  device_token_id uuid references device_token(id) on delete set null,
  channel         varchar(10)  not null,
  recipient       varchar(255) not null,                    -- email hoáº·c token/ user id
  status          varchar(20)  not null default 'PENDING',
  sent_at         timestamptz,
  failed_at       timestamptz,
  error_message   text,
  retry_count     int          not null default 0,
  next_retry_at   timestamptz,
  is_retryable    boolean      not null default true,
  retry_limit     int          not null default 3,
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now(),
  constraint ck_channel_type   check (channel in ('EMAIL','PUSH','IN_APP')),
  constraint ck_channel_status check (status in ('PENDING','SENT','FAILED','CANCELLED')),
  constraint ck_channel_retry  check (retry_count >= 0 and retry_limit >= 0)
);
create index ix_channel_notification on notification_channel (notification_id);
create index ix_channel_device_token on notification_channel (device_token_id) where device_token_id is not null;
-- job gá»­i / gá»­i láº¡i
create index ix_channel_dispatch on notification_channel (next_retry_at)
  where status in ('PENDING','FAILED') and is_retryable;

create table notification_delivery_attempt (
  id                      uuid primary key default gen_random_uuid(),
  notification_channel_id uuid not null references notification_channel(id) on delete cascade,
  attempt_no              int  not null,
  status                  varchar(20) not null,
  started_at              timestamptz not null default now(),
  finished_at             timestamptz,
  error_code              varchar(50),
  error_message           text,
  provider_message_id     varchar(150),
  constraint uq_delivery_attempt unique (notification_channel_id, attempt_no)
);

create table event_log (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid         not null,
  event_type      varchar(100) not null,
  source          varchar(50),
  trace_id        varchar(64),
  action          varchar(50),
  message         text,
  operator_id     uuid,
  operator        varchar(100),
  occurred_at     timestamptz  not null default now(),
  payload         jsonb,
  notification_id uuid references notification(id) on delete set null
);
create index ix_event_log_event        on event_log (event_id);
create index ix_event_log_notification on event_log (notification_id) where notification_id is not null;
create index ix_event_log_time         on event_log (occurred_at desc);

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

