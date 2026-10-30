SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V6__add_avatar_and_bio_to_users
-- Add avatar_url, bio, and alias to users table for profile customization
-- =====================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS bio TEXT,
    ADD COLUMN IF NOT EXISTS alias VARCHAR(60);
