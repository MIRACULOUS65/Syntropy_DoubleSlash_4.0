-- SYNTROPY Database Schema
-- Run this migration against your Supabase PostgreSQL instance

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ──────────────────────────────────────────────────────────
-- NODES TABLE
-- Stores all registered liquidity node information
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS nodes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address   TEXT UNIQUE NOT NULL,
  name             TEXT NOT NULL,
  latitude         FLOAT NOT NULL,
  longitude        FLOAT NOT NULL,
  liquidity        INT DEFAULT 0,         -- declared cash in paise (₹1 = 100 paise)
  fee              FLOAT DEFAULT 1.0,      -- fee percentage
  reputation       INT DEFAULT 50,         -- -100 to 100 scale
  is_verified      BOOLEAN DEFAULT false,
  is_active        BOOLEAN DEFAULT true,
  stake_amount     NUMERIC(18,6) DEFAULT 0, -- stake in MATIC
  node_type        TEXT DEFAULT 'shop',     -- shop|kiosk|vendor|atm
  credential_hash  TEXT,                    -- IPFS hash of verifiable credential
  created_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for geospatial searches (lat/lng bounding box)
CREATE INDEX IF NOT EXISTS idx_nodes_location ON nodes (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_nodes_active ON nodes (is_active, is_verified);
CREATE INDEX IF NOT EXISTS idx_nodes_wallet ON nodes (wallet_address);

-- ──────────────────────────────────────────────────────────
-- TRANSACTIONS TABLE  
-- Tracks all liquidity exchange transactions
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_wallet      TEXT NOT NULL,
  node_id          UUID REFERENCES nodes(id) ON DELETE SET NULL,
  amount           NUMERIC(18,2) NOT NULL,   -- amount in INR paise or smallest unit
  fee_amount       NUMERIC(18,2) DEFAULT 0,
  status           TEXT DEFAULT 'pending',    -- pending|user_confirmed|node_confirmed|completed|disputed|refunded|expired
  direction        TEXT DEFAULT 'digital_to_cash', -- digital_to_cash|cash_to_digital
  escrow_tx_hash   TEXT,                      -- On-chain escrow creation tx
  escrow_id        TEXT,                      -- bytes32 escrow ID on-chain
  voucher_id       TEXT,                      -- Redis voucher reference
  presence_nonce   TEXT,                      -- QR nonce for proof-of-presence
  ipfs_hash        TEXT,                      -- IPFS metadata hash
  created_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  confirmed_at     TIMESTAMP WITH TIME ZONE,
  completed_at     TIMESTAMP WITH TIME ZONE,
  expires_at       TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '1 hour')
);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (user_wallet);
CREATE INDEX IF NOT EXISTS idx_transactions_node ON transactions (node_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions (status);
CREATE INDEX IF NOT EXISTS idx_transactions_escrow ON transactions (escrow_id);

-- ──────────────────────────────────────────────────────────
-- QR NONCES TABLE
-- Tracks QR challenge nonces for proof-of-presence
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS qr_nonces (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonce          TEXT UNIQUE NOT NULL,
  node_id        UUID REFERENCES nodes(id),
  transaction_id UUID REFERENCES transactions(id),
  is_used        BOOLEAN DEFAULT false,
  expires_at     TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '10 minutes'),
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_nonces_nonce ON qr_nonces (nonce);

-- ──────────────────────────────────────────────────────────
-- REPUTATION LOG TABLE
-- Tracks reputation change history
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reputation_log (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id        UUID REFERENCES nodes(id),
  delta          INT NOT NULL,
  reason         TEXT,
  transaction_id UUID REFERENCES transactions(id),
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────────
-- TRIGGERS: updated_at auto-update
-- ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER nodes_updated_at
  BEFORE UPDATE ON nodes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ──────────────────────────────────────────────────────────
-- SEED DATA: Insert a few demo nodes (Kolkata area)
-- ──────────────────────────────────────────────────────────
INSERT INTO nodes (wallet_address, name, latitude, longitude, liquidity, fee, reputation, is_verified, node_type)
VALUES
  ('0xFB33e63226eE6D171AE13cB6d8c416501bd3daEb', 'Park Street Kiosk', 22.5520, 88.3515, 50000, 1.0, 85, true, 'kiosk'),
  ('0x1111111111111111111111111111111111111111', 'Jadavpur Campus Store', 22.4981, 88.3714, 25000, 0.5, 70, true, 'shop'),
  ('0x2222222222222222222222222222222222222222', 'Salt Lake Vendor', 22.5737, 88.4177, 75000, 1.5, 90, true, 'vendor'),
  ('0x3333333333333333333333333333333333333333', 'Howrah Bridge Stop', 22.5851, 88.3421, 30000, 1.0, 65, false, 'shop'),
  ('0x4444444444444444444444444444444444444444', 'New Town Hub', 22.5874, 88.4777, 100000, 0.75, 95, true, 'kiosk')
ON CONFLICT (wallet_address) DO NOTHING;
