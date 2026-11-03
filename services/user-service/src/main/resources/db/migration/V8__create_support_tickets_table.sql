SET search_path TO user_svc;

CREATE TABLE IF NOT EXISTS support_ticket (
    ticket_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number   VARCHAR(50) NOT NULL UNIQUE,
    subject         VARCHAR(255) NOT NULL,
    category        VARCHAR(50) NOT NULL DEFAULT 'GENERAL_INQUIRY',
    priority        VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    status          VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    assigned_to     VARCHAR(100) DEFAULT 'Unassigned',
    user_name       VARCHAR(100) NOT NULL DEFAULT 'Support Administrator',
    user_email      VARCHAR(150) NOT NULL DEFAULT 'admin@nexus.com',
    description     TEXT,
    attachments     TEXT DEFAULT '[]',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO support_ticket (
    ticket_number, subject, category, priority, status, assigned_to,
    user_name, user_email, description
) VALUES
(
    'TCK-1001', 'Suspicious Bid Sniping Pattern on Lot #4421', 'ACCOUNT_SECURITY', 'HIGH', 'OPEN',
    'Marcus Kane (Lead Investigator)', 'Văn Khánh', 'khanh.van@nexus.com',
    'Multiple bids submitted within 120ms from identical device fingerprint across distinct IP subnets.'
),
(
    'TCK-1002', 'Escrow Release Delay Following Arbitration DSP-8821', 'BILLING_ESCROW', 'MEDIUM', 'OPEN',
    'Elena Rostova (Compliance Desk)', 'Nexus Audio Lab', 'support@nexusaudio.com',
    'Merchant claims payout trigger not received after buyer dispute marked resolved by admin.'
),
(
    'TCK-1003', 'Seller Verification Document Re-upload Request', 'KYC_ONBOARDING', 'LOW', 'RESOLVED',
    'Support Team', 'Test Seller', 'seller@nexus.com',
    'Business registration certificate update processed and verified.'
)
ON CONFLICT (ticket_number) DO NOTHING;

