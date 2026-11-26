SET search_path TO notification_svc, extensions, public;

-- =====================================================================
-- notification_svc :: V5__add_chat_message_seq
-- Monotonic per-conversation sequence number (`seq`) to guarantee strict
-- deterministic ordering between Party A and Party B regardless of clock skew.
-- =====================================================================

ALTER TABLE chat_messages
    ADD COLUMN IF NOT EXISTS seq BIGINT NOT NULL DEFAULT 0;

ALTER TABLE chat_conversations
    ADD COLUMN IF NOT EXISTS last_message_seq BIGINT NOT NULL DEFAULT 0;

WITH ranked AS (
    SELECT message_id,
           ROW_NUMBER() OVER (
               PARTITION BY conversation_id
               ORDER BY created_at ASC, message_id ASC
           ) AS rn
    FROM chat_messages
)
UPDATE chat_messages m
SET seq = r.rn
FROM ranked r
WHERE m.message_id = r.message_id
  AND m.seq = 0;

UPDATE chat_conversations c
SET last_message_seq = COALESCE(sub.max_seq, 0)
FROM (
    SELECT conversation_id, MAX(seq) AS max_seq
    FROM chat_messages
    GROUP BY conversation_id
) sub
WHERE c.conversation_id = sub.conversation_id;

CREATE INDEX IF NOT EXISTS idx_chat_msg_conv_seq
    ON chat_messages (conversation_id, seq DESC)
    WHERE is_deleted = FALSE;
