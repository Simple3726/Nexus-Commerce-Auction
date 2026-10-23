SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V5__seed_admin_nexus2
-- Seed default system administrator account for operations & management
-- =====================================================================

INSERT INTO users (
    id,
    full_name,
    email,
    password_hash,
    role,
    reputation_score,
    auctions_won,
    total_tx,
    status,
    active,
    created_at,
    updated_at
)
VALUES (
    '0c11b6db-53ea-4646-9034-5d327b77553c',
    'Admin Nexus',
    'adminnexus2@gmail.com',
    '$2a$10$2OtU6VV0SYHxasC7z.5rXObsZi26baLVwYJfcvYqNNcQnP1HIZw.K',
    'ADMIN',
    100,
    0,
    0,
    'ACTIVE',
    TRUE,
    NOW(),
    NOW()
)
ON CONFLICT (email) DO UPDATE SET
    role = 'ADMIN',
    password_hash = EXCLUDED.password_hash,
    status = 'ACTIVE',
    active = TRUE,
    updated_at = NOW();
