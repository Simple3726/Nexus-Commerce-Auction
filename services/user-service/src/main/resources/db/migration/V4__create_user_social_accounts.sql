SET search_path TO user_svc;

-- Flyway migration V4: Bang lien ket tai khoan mang xa hoi (Google, Facebook, etc.)
-- user-service | nexus-ecommerce-auction

-- Cho phep password_hash null doi voi nguoi dung dang nhap bang OAuth2 / Social
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS user_social_accounts (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         VARCHAR(50)  NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    email            VARCHAR(200),
    avatar_url       VARCHAR(500),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_social_provider_user_id UNIQUE (provider, provider_user_id)
);

CREATE INDEX IF NOT EXISTS idx_social_accounts_user_id ON user_social_accounts (user_id);
CREATE INDEX IF NOT EXISTS idx_social_accounts_provider ON user_social_accounts (provider, provider_user_id);

COMMENT ON TABLE  user_social_accounts IS 'Bang lien ket tai khoan mang xa hoi (Google, Facebook, etc.)';
COMMENT ON COLUMN user_social_accounts.provider_user_id IS 'Subject identifier tu OAuth2 Provider (e.g. sub trong Google ID Token)';
