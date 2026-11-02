SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V7__add_alias_to_users
-- Add alias to users table for profile customization
-- =====================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS alias VARCHAR(60);

