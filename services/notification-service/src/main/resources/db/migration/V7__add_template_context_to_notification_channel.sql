SET search_path TO notification_svc, extensions, public;

-- =====================================================================
-- notification_svc :: V7__add_template_context_to_notification_channel
-- Persist original email template name, serialized template variables,
-- and rendered subject on notification_channel so EmailRetryWorker
-- re-renders the exact original template instead of falling back to generic.html.
-- =====================================================================

ALTER TABLE notification_channel
    ADD COLUMN IF NOT EXISTS template_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS template_vars TEXT,
    ADD COLUMN IF NOT EXISTS rendered_subject VARCHAR(255);

