-- Sampaharu Coffee - D1 initial schema (multi-tenant)
-- Sumber: docs/MULTITENANT_D1_DESIGN.md (versi final, T1-T11).
--
-- Catatan D1:
-- - Foreign key selalu ditegakkan oleh D1. Jangan memakai PRAGMA foreign_keys = OFF.
-- - PRAGMA defer_foreign_keys = ON hanya dipakai jika import perlu menunda pengecekan.
-- - Tidak ada BEGIN/COMMIT/ROLLBACK di sini; D1 menjalankan migration dalam transaksi implisit.
-- - Semua tabel bisnis memakai tenant_id dan primary key komposit.
-- - Relasi ke tenants memakai ON DELETE RESTRICT; tenant dinonaktifkan lewat status = 'inactive'.

CREATE TABLE IF NOT EXISTS tenants (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  custom_domain TEXT,
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'suspended', 'inactive')),
  plan          TEXT NOT NULL DEFAULT 'starter',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL DEFAULT 0
);

-- Satu custom domain hanya boleh dipakai satu tenant.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_custom_domain
  ON tenants(custom_domain COLLATE NOCASE)
  WHERE custom_domain IS NOT NULL;

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'disabled')),
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tenant_members (
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'staff'
             CHECK (role IN ('owner', 'admin', 'staff')),
  status     TEXT NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'disabled')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_members_user
  ON tenant_members(user_id, status);

CREATE TABLE IF NOT EXISTS tenant_settings (
  tenant_id       TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  brand_name      TEXT NOT NULL DEFAULT '',
  logo_url        TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  opening_hours   TEXT NOT NULL DEFAULT '',
  open_status     TEXT NOT NULL DEFAULT 'Buka',
  payment_mode    TEXT NOT NULL DEFAULT 'dummy',
  theme_colors    TEXT NOT NULL DEFAULT '{}',
  currency        TEXT NOT NULL DEFAULT 'IDR',
  timezone        TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  updated_at      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  tenant_id   TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id          TEXT NOT NULL,
  name        TEXT NOT NULL,
  tag         TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price       INTEGER NOT NULL DEFAULT 0,
  category    TEXT NOT NULL DEFAULT '',
  available   INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  visual      TEXT NOT NULL DEFAULT '',
  image       TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS ingredients (
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id           TEXT NOT NULL,
  name         TEXT NOT NULL,
  unit         TEXT NOT NULL DEFAULT '',
  stock        REAL NOT NULL DEFAULT 0,
  safety_stock REAL NOT NULL DEFAULT 0,
  rop          REAL NOT NULL DEFAULT 0,
  daily_use    REAL NOT NULL DEFAULT 0,
  supplier     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS recipes (
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  product_id    TEXT NOT NULL,
  ingredient_id TEXT NOT NULL,
  amount        REAL NOT NULL DEFAULT 0,
  unit          TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, product_id, ingredient_id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES products(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ingredient_id)
    REFERENCES ingredients(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  tenant_id         TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id                TEXT NOT NULL,
  date              TEXT NOT NULL DEFAULT '',
  customer          TEXT NOT NULL DEFAULT '',
  phone             TEXT NOT NULL DEFAULT '',
  channel           TEXT NOT NULL DEFAULT 'Customer Web',
  items_label       TEXT NOT NULL DEFAULT '',
  items_json        TEXT NOT NULL DEFAULT '[]',
  payment           TEXT NOT NULL DEFAULT '',
  total             INTEGER NOT NULL DEFAULT 0,
  payment_status    TEXT NOT NULL DEFAULT 'Menunggu',
  order_status      TEXT NOT NULL DEFAULT 'Diproses',
  payment_reference TEXT NOT NULL DEFAULT '',
  whatsapp_link     TEXT NOT NULL DEFAULT '',
  note              TEXT NOT NULL DEFAULT '',
  created_at        INTEGER NOT NULL DEFAULT 0,
  updated_at        INTEGER NOT NULL DEFAULT 0,
  owner_update      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id            TEXT NOT NULL,
  time          TEXT NOT NULL DEFAULT '',
  ingredient_id TEXT NOT NULL,
  change_amount REAL NOT NULL DEFAULT 0,
  source        TEXT NOT NULL DEFAULT '',
  note          TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id),
  -- Riwayat pergerakan stok dipertahankan walaupun bahan dihapus/nonaktif.
  FOREIGN KEY (tenant_id, ingredient_id)
    REFERENCES ingredients(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id            TEXT NOT NULL,
  supplier      TEXT NOT NULL DEFAULT '',
  item          TEXT NOT NULL DEFAULT '',
  total         INTEGER NOT NULL DEFAULT 0,
  eta           TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'Draf',
  stock_applied INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS reseller_shipments (
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id         TEXT NOT NULL,
  reseller   TEXT NOT NULL DEFAULT '',
  item       TEXT NOT NULL DEFAULT '',
  amount     INTEGER NOT NULL DEFAULT 0,
  unit       TEXT NOT NULL DEFAULT 'cup',
  shipped_at TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'Dikirim',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS page_contents (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  page_key  TEXT NOT NULL,
  title     TEXT NOT NULL DEFAULT '',
  subtitle  TEXT NOT NULL DEFAULT '',
  body      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, page_key)
);

CREATE TABLE IF NOT EXISTS flex_settings (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, key)
);

CREATE INDEX IF NOT EXISTS idx_products_tenant_category
  ON products(tenant_id, category, available);

CREATE INDEX IF NOT EXISTS idx_ingredients_tenant_name
  ON ingredients(tenant_id, name);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created
  ON orders(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status
  ON orders(tenant_id, order_status, payment_status);

CREATE INDEX IF NOT EXISTS idx_movements_tenant_time
  ON stock_movements(tenant_id, time DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant_status
  ON purchase_orders(tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_reseller_tenant_date
  ON reseller_shipments(tenant_id, shipped_at DESC);

-- Tabel opsional sesuai rancangan final.
CREATE TABLE IF NOT EXISTS owner_sessions (
  id         TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_sessions_expiry
  ON owner_sessions(expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_time
  ON audit_logs(tenant_id, created_at DESC);
