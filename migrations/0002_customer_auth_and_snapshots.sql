-- Safe additive migration: customer auth, order status history, HPP/payment snapshots.
-- No DROP/DELETE/TRUNCATE. Safe to run multiple times.

CREATE TABLE IF NOT EXISTS customers (
  tenant_id     TEXT NOT NULL,
  id            TEXT NOT NULL,
  email         TEXT NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  phone         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'disabled')),
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, email),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant_email
  ON customers(tenant_id, email);

CREATE TABLE IF NOT EXISTS customer_sessions (
  tenant_id  TEXT NOT NULL,
  id         TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  revoked_at INTEGER,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id)
    REFERENCES customers(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_customer_sessions_lookup
  ON customer_sessions(tenant_id, customer_id, expires_at);

CREATE TABLE IF NOT EXISTS order_status_history (
  tenant_id   TEXT NOT NULL,
  id          TEXT NOT NULL,
  order_id    TEXT NOT NULL,
  from_status TEXT NOT NULL DEFAULT '',
  to_status   TEXT NOT NULL,
  actor_type  TEXT NOT NULL DEFAULT 'system',
  actor_id    TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id)
    REFERENCES orders(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order
  ON order_status_history(tenant_id, order_id, created_at);

-- Optional snapshot table for per-item lines (additive). If base schema already has it, this is harmless.
CREATE TABLE IF NOT EXISTS order_items (
  tenant_id   TEXT NOT NULL,
  id          TEXT NOT NULL,
  order_id    TEXT NOT NULL,
  product_id  TEXT NOT NULL,
  qty         INTEGER NOT NULL,
  options     TEXT NOT NULL DEFAULT '',
  subtotal    INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL DEFAULT 0,
  product_name TEXT NOT NULL DEFAULT '',
  unit_price  INTEGER NOT NULL DEFAULT 0,
  line_total  INTEGER NOT NULL DEFAULT 0,
  hpp_unit    INTEGER,
  hpp_total   INTEGER,
  recipe_snapshot_json TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

-- Additive columns for snapshots/idempotency (SQLite/D1 supports ADD COLUMN).
ALTER TABLE orders ADD COLUMN customer_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'dummy';
ALTER TABLE orders ADD COLUMN payment_external_id TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN paid_at INTEGER;
ALTER TABLE orders ADD COLUMN subtotal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN hpp_total INTEGER;
ALTER TABLE orders ADD COLUMN revenue_total INTEGER;
ALTER TABLE orders ADD COLUMN gross_profit INTEGER;
ALTER TABLE orders ADD COLUMN inventory_applied_at INTEGER;
ALTER TABLE orders ADD COLUMN cancelled_at INTEGER;


CREATE TABLE IF NOT EXISTS payments (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Menunggu',
  reference TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'dummy',
  external_id TEXT NOT NULL DEFAULT '',
  raw_status TEXT NOT NULL DEFAULT '',
  verified_at INTEGER,
  idempotency_key TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);
ALTER TABLE payments ADD COLUMN provider TEXT NOT NULL DEFAULT 'dummy';
ALTER TABLE payments ADD COLUMN external_id TEXT NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN raw_status TEXT NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN verified_at INTEGER;
ALTER TABLE payments ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_orders_tenant_customer
  ON orders(tenant_id, customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_external
  ON payments(tenant_id, provider, external_id);

ALTER TABLE ingredients ADD COLUMN cost_per_unit INTEGER;
ALTER TABLE products ADD COLUMN cost_price INTEGER;
CREATE INDEX IF NOT EXISTS idx_payments_tenant_external ON payments(tenant_id,provider,external_id);
