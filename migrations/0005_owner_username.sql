-- Additive: optional username untuk login Owner (email ATAU username).
-- Dijalankan sekali oleh Wrangler; guard runtime di src/worker/db.js menjaga
-- kompatibilitas jika kolom sudah ada. Tidak ada DROP/DELETE/TRUNCATE.

ALTER TABLE users ADD COLUMN username TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username
  ON users(username COLLATE NOCASE)
  WHERE username IS NOT NULL AND username != '';
