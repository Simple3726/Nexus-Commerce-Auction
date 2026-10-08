CREATE SCHEMA IF NOT EXISTS user_svc;
SET search_path TO user_svc;

-- Flyway migration V1: táº¡o báº£ng users
-- user-service | nexus-ecommerce-auction

CREATE TABLE IF NOT EXISTS users (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name        VARCHAR(120) NOT NULL,
    email            VARCHAR(200) NOT NULL,
    phone            VARCHAR(20),
    password_hash    VARCHAR(255) NOT NULL,
    role             VARCHAR(20)  NOT NULL DEFAULT 'BUYER',
    reputation_score INT          NOT NULL DEFAULT 100,
    auctions_won     INT          NOT NULL DEFAULT 0,
    total_tx         INT          NOT NULL DEFAULT 0,
    gender           VARCHAR(10),
    active           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT uq_users_phone UNIQUE (phone),
    CONSTRAINT chk_users_role CHECK (role IN ('BUYER','SELLER','ADMIN'))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);

COMMENT ON TABLE  users                IS 'TÃ i khoáº£n ngÆ°á»i dÃ¹ng Nexus';
COMMENT ON COLUMN users.reputation_score IS 'Äiá»ƒm uy tÃ­n 0-100, tÄƒng sau giao dá»‹ch thÃ nh cÃ´ng';

