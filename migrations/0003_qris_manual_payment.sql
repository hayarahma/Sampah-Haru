-- Safe additive migration for manual QRIS + payment proof verification.
-- No DROP/DELETE/TRUNCATE.

ALTER TABLE tenant_settings ADD COLUMN qris_image_key TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_settings ADD COLUMN qris_merchant_name TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_settings ADD COLUMN qris_instructions TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_settings ADD COLUMN qris_enabled INTEGER NOT NULL DEFAULT 0;

ALTER TABLE orders ADD COLUMN payment_proof_key TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN payment_proof_uploaded_at INTEGER;
ALTER TABLE orders ADD COLUMN payment_proof_status TEXT NOT NULL DEFAULT ''; -- pending|approved|rejected|''
ALTER TABLE orders ADD COLUMN payment_verified_by TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN payment_verified_at INTEGER;
ALTER TABLE orders ADD COLUMN payment_rejection_reason TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_orders_payment_proof_status ON orders(tenant_id, payment_proof_status);
