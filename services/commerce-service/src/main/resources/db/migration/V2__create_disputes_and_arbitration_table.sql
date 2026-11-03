SET search_path TO commerce_svc;

CREATE TABLE IF NOT EXISTS dispute (
  dispute_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_code       VARCHAR(50) NOT NULL UNIQUE,
  order_id           UUID,
  buyer_id           VARCHAR(50) NOT NULL DEFAULT 'USR-101',
  buyer_name         VARCHAR(100) NOT NULL DEFAULT 'Verified Buyer',
  buyer_trust_score  INT DEFAULT 90,
  seller_id          VARCHAR(50) NOT NULL DEFAULT 'SLR-202',
  seller_name        VARCHAR(100) NOT NULL DEFAULT 'Verified Seller',
  seller_trust_score INT DEFAULT 85,
  item_title         VARCHAR(255) NOT NULL,
  escrow_amount      NUMERIC(19,2) NOT NULL DEFAULT 0,
  escrow_state       VARCHAR(20) NOT NULL DEFAULT 'locked',
  priority           VARCHAR(20) NOT NULL DEFAULT 'high',
  dispute_type       VARCHAR(50) NOT NULL DEFAULT 'non_delivery',
  type_badge         VARCHAR(50) NOT NULL DEFAULT 'NON-DELIVERY',
  status             VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  reason_title       VARCHAR(255) NOT NULL,
  reason_desc        TEXT,
  resolution_type    VARCHAR(30),
  trust_penalty      INT DEFAULT 0,
  admin_notes        TEXT,
  resolved_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO dispute (
  dispute_code, buyer_id, buyer_name, buyer_trust_score,
  seller_id, seller_name, seller_trust_score,
  item_title, escrow_amount, escrow_state, priority, dispute_type, type_badge, status, reason_title, reason_desc
) VALUES
(
  'DSP-8821', 'USR-6f5a', 'Khánh Văn', 94,
  'USR-008e', 'Nexus Audio Lab', 88,
  'Sony WH-1000XM5 Wireless Noise Cancelling Headphones - Studio Edition',
  349.00, 'locked', 'high', 'non_delivery', 'NON-DELIVERY', 'OPEN',
  'Package Marked Delivered but Not Received by Recipient',
  'Buyer claims courier driver signed delivery with an unrecognizable signature. GPS scan radius shows 1.2km mismatch with registered residential shipping address.'
),
(
  'DSP-8820', 'USR-0709', 'Test User', 78,
  'USR-9921', 'Horizon Horology', 92,
  'Vintage 1968 Omega Seamaster Automatic Chronometer',
  1250.00, 'locked', 'urgent', 'authenticity', 'AUTHENTICITY', 'UNDER REVIEW',
  'Counterfeit Bezel and Re-dial Concerns on Luxury Lot',
  'Buyer brought lot to authorized Omega service center in Hanoi. Certificate issued stating bezel insert and date wheel are non-original aftermarket replacements.'
),
(
  'DSP-8819', 'USR-3321', 'Minh Trần', 96,
  'USR-1142', 'Saigon Vintage Vault', 65,
  'Leica M6 TTL 0.72 Black Chrome Rangefinder Camera',
  2800.00, 'locked', 'high', 'condition', 'DAMAGED LOT', 'UNDER REVIEW',
  'Severe Unreported Fungus in Optical Viewfinder',
  'Item description stated mint condition with clean optics. High-resolution macro photos show extensive mycelium growth across rangefinder prisms.'
)
ON CONFLICT (dispute_code) DO NOTHING;

