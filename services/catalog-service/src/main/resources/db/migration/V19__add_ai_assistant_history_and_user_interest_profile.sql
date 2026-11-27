-- =====================================================================
-- catalog-service :: V19__add_ai_assistant_history_and_user_interest_profile.sql
-- Persists AI Shopping Assistant chat history sessions, policy consent,
-- and user product interest profiles per account in PostgreSQL.
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

CREATE TABLE IF NOT EXISTS catalog_svc.ai_assistant_sessions (
    id                      UUID PRIMARY KEY,
    user_id                 UUID NOT NULL,
    title                   VARCHAR(200) NOT NULL,
    preview                 VARCHAR(500),
    messages_json           TEXT NOT NULL,
    requirement_state_json  TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_sessions_user_updated
    ON catalog_svc.ai_assistant_sessions (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS catalog_svc.user_interest_profiles (
    user_id                 UUID PRIMARY KEY,
    top_domain              VARCHAR(50),
    top_domain_label        VARCHAR(150),
    top_query_keyword       VARCHAR(150),
    domain_scores_json      TEXT NOT NULL DEFAULT '{}',
    keyword_counts_json     TEXT NOT NULL DEFAULT '{}',
    preferred_brands_json   TEXT NOT NULL DEFAULT '[]',
    last_max_price          NUMERIC(15, 2),
    policy_accepted         BOOLEAN NOT NULL DEFAULT FALSE,
    policy_version          VARCHAR(20),
    policy_accepted_at      TIMESTAMPTZ,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_interest_profiles_top_domain
    ON catalog_svc.user_interest_profiles (top_domain);
