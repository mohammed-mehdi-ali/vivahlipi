CREATE TABLE IF NOT EXISTS purchases (
  token_hash TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  invitation_id TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  claimed_at INTEGER
);
