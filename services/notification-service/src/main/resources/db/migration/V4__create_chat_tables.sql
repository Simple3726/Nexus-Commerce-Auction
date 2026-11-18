SET search_path TO notification_svc, extensions, public;

-- =====================================================================
-- notification_svc :: V4__create_chat_tables
-- Chat Bounded-Context Tables (COMMERCE, AUCTION, COMPLAINT)
-- Isolated inside notification_svc with zero cross-schema foreign keys.
-- =====================================================================

-- 1. chat_conversations
CREATE TABLE IF NOT EXISTS chat_conversations (
    conversation_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_type          VARCHAR(20)  NOT NULL,
    status                VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    buyer_id              UUID         NOT NULL,
    seller_id             UUID         NOT NULL,
    dispute_id            UUID,
    dispute_code          VARCHAR(50),
    order_id              UUID,
    complaint_item_title  VARCHAR(255),
    complaint_reason      VARCHAR(255),
    complaint_status      VARCHAR(30),
    last_message_id       UUID,
    last_message_preview  VARCHAR(300),
    last_message_at       TIMESTAMPTZ,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_chat_conv_channel_type  CHECK (channel_type IN ('COMMERCE', 'AUCTION', 'COMPLAINT')),
    CONSTRAINT ck_chat_conv_status        CHECK (status IN ('ACTIVE', 'CLOSED', 'ARCHIVED')),
    CONSTRAINT ck_chat_conv_no_self_chat  CHECK (buyer_id <> seller_id),
    CONSTRAINT ck_chat_conv_complaint_req CHECK (channel_type <> 'COMPLAINT' OR dispute_code IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_conv_direct_pair
    ON chat_conversations (channel_type, buyer_id, seller_id)
    WHERE channel_type IN ('COMMERCE', 'AUCTION');

CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_conv_complaint_code
    ON chat_conversations (dispute_code)
    WHERE channel_type = 'COMPLAINT' AND dispute_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_conv_sort
    ON chat_conversations (COALESCE(last_message_at, created_at) DESC, conversation_id DESC);

CREATE INDEX IF NOT EXISTS idx_chat_conv_dispute_trgm
    ON chat_conversations USING GIN (dispute_code extensions.gin_trgm_ops)
    WHERE dispute_code IS NOT NULL;

-- 2. chat_conversation_participants
CREATE TABLE IF NOT EXISTS chat_conversation_participants (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id       UUID         NOT NULL REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
    user_id               UUID         NOT NULL,
    participant_role      VARCHAR(20)  NOT NULL,
    display_name          VARCHAR(150) NOT NULL DEFAULT 'Nexus User',
    avatar_url            TEXT,
    joined_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_read_at          TIMESTAMPTZ,
    last_read_message_id  UUID,
    unread_count          INT          NOT NULL DEFAULT 0,
    is_active             BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_chat_participant_conv_user UNIQUE (conversation_id, user_id),
    CONSTRAINT ck_chat_participant_role      CHECK (participant_role IN ('BUYER', 'SELLER', 'ADMIN', 'MODERATOR')),
    CONSTRAINT ck_chat_participant_unread    CHECK (unread_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_chat_participant_user_role
    ON chat_conversation_participants (user_id, participant_role, conversation_id)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_chat_participant_name_trgm
    ON chat_conversation_participants USING GIN (display_name extensions.gin_trgm_ops);

-- 3. chat_messages
CREATE TABLE IF NOT EXISTS chat_messages (
    message_id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id         UUID         NOT NULL REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
    sender_id               UUID         NOT NULL,
    sender_role             VARCHAR(20)  NOT NULL,
    message_type            VARCHAR(20)  NOT NULL DEFAULT 'TEXT',
    content                 TEXT,
    client_message_id       VARCHAR(100) NOT NULL,
    attached_item_type      VARCHAR(20),
    attached_item_id        UUID,
    attached_variant_id     UUID,
    attached_item_snapshot  JSONB,
    is_deleted              BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_chat_msg_idempotency        UNIQUE (conversation_id, sender_id, client_message_id),
    CONSTRAINT ck_chat_msg_sender_role        CHECK (sender_role IN ('BUYER', 'SELLER', 'ADMIN', 'MODERATOR', 'SYSTEM')),
    CONSTRAINT ck_chat_msg_type               CHECK (message_type IN ('TEXT', 'IMAGE', 'ITEM_SHARE', 'SYSTEM')),
    CONSTRAINT ck_chat_msg_content_len        CHECK (content IS NULL OR char_length(content) <= 4000),
    CONSTRAINT ck_chat_msg_attached_item_type CHECK (attached_item_type IS NULL OR attached_item_type IN ('PRODUCT', 'AUCTION'))
);

CREATE INDEX IF NOT EXISTS idx_chat_msg_cursor_page
    ON chat_messages (conversation_id, created_at DESC, message_id DESC)
    WHERE is_deleted = FALSE;

-- 4. chat_message_attachments
CREATE TABLE IF NOT EXISTS chat_message_attachments (
    attachment_id    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id       UUID         NOT NULL REFERENCES chat_messages(message_id) ON DELETE CASCADE,
    conversation_id  UUID         NOT NULL REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
    media_id         VARCHAR(150),
    file_name        VARCHAR(255) NOT NULL,
    file_url         TEXT         NOT NULL,
    content_type     VARCHAR(100) NOT NULL,
    file_size_bytes  BIGINT       NOT NULL,
    sort_order       INT          NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_chat_att_content_type CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT ck_chat_att_file_size    CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
    CONSTRAINT ck_chat_att_sort_order   CHECK (sort_order >= 0)
);

CREATE INDEX IF NOT EXISTS idx_chat_attachment_msg
    ON chat_message_attachments (message_id, sort_order ASC);

-- 5. chat_conversation_items
CREATE TABLE IF NOT EXISTS chat_conversation_items (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id       UUID         NOT NULL REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
    item_type             VARCHAR(20)  NOT NULL,
    item_id               UUID         NOT NULL,
    variant_id            UUID,
    normalized_variant_id UUID         NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
    item_title            VARCHAR(255) NOT NULL,
    item_snapshot         JSONB        NOT NULL,
    first_shared_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_shared_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    first_shared_by       UUID         NOT NULL,
    last_shared_by        UUID         NOT NULL,
    share_count           INT          NOT NULL DEFAULT 1,

    CONSTRAINT ck_chat_conv_item_type         CHECK (item_type IN ('PRODUCT', 'AUCTION')),
    CONSTRAINT ck_chat_conv_item_norm_variant CHECK (
        normalized_variant_id = COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
    ),
    CONSTRAINT ck_chat_conv_item_shared_times CHECK (last_shared_at >= first_shared_at),
    CONSTRAINT ck_chat_conv_item_share_count  CHECK (share_count >= 1),
    CONSTRAINT uq_chat_conv_item              UNIQUE (conversation_id, item_type, item_id, normalized_variant_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_conv_item_sort
    ON chat_conversation_items (conversation_id, last_shared_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_conv_item_title_trgm
    ON chat_conversation_items USING GIN (item_title extensions.gin_trgm_ops);

-- 6. chat_outbox_events (Lease-Based Crash-Consistent Outbox)
CREATE TABLE IF NOT EXISTS chat_outbox_events (
    event_id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID        NOT NULL,
    message_id      UUID,
    event_type      VARCHAR(40) NOT NULL,
    payload         JSONB       NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    claim_owner     VARCHAR(150),
    lease_until     TIMESTAMPTZ,
    retry_count     INT         NOT NULL DEFAULT 0,
    next_retry_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMPTZ,

    CONSTRAINT ck_chat_outbox_event_type  CHECK (event_type IN ('CHAT_MESSAGE_CREATED', 'CHAT_CONVERSATION_READ')),
    CONSTRAINT ck_chat_outbox_status      CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED')),
    CONSTRAINT ck_chat_outbox_retry_count CHECK (retry_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_chat_outbox_claimable
    ON chat_outbox_events (next_retry_at ASC, created_at ASC)
    WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_chat_outbox_expired_lease
    ON chat_outbox_events (lease_until ASC)
    WHERE status = 'PROCESSING';

CREATE INDEX IF NOT EXISTS idx_chat_outbox_cleanup
    ON chat_outbox_events (published_at ASC)
    WHERE status = 'PUBLISHED';
