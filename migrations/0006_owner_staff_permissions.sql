-- Additive: akun Staff dengan hak akses, undangan Main Owner, dan batas 5 akun.
-- Tidak ada DROP/DELETE/TRUNCATE data bisnis.

ALTER TABLE tenant_members ADD COLUMN permissions TEXT;

-- Akun non-Main Owner yang sudah ada tetap memiliki akses penuh ke fitur bisnis
-- (kecuali pengelolaan akun yang selalu khusus Main Owner).
UPDATE tenant_members
SET permissions = '["transactions","products","recipes","stock","analysis","restock","reports","settings","menu","flexible"]'
WHERE permissions IS NULL AND COALESCE(is_main, 0) = 0;

CREATE TABLE IF NOT EXISTS owner_invites (
  id          TEXT PRIMARY KEY,
  tenant_id   TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  created_by  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permissions TEXT NOT NULL DEFAULT '[]',
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  used_by     TEXT,
  revoked_at  INTEGER,
  created_at  INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_invites_code
  ON owner_invites(code_hash);

CREATE INDEX IF NOT EXISTS idx_owner_invites_tenant
  ON owner_invites(tenant_id, expires_at DESC);

-- Batas 5 akun aktif ditegakkan di database, bukan hanya di kode aplikasi.
CREATE TRIGGER IF NOT EXISTS trg_tenant_members_max5_insert
BEFORE INSERT ON tenant_members
WHEN NEW.status = 'active' AND (SELECT COUNT(*) FROM tenant_members WHERE tenant_id = NEW.tenant_id AND status = 'active') >= 5
BEGIN SELECT RAISE(ABORT, 'MAX_ACCOUNTS_REACHED'); END;

CREATE TRIGGER IF NOT EXISTS trg_tenant_members_max5_update
BEFORE UPDATE OF status, tenant_id ON tenant_members
WHEN NEW.status = 'active' AND OLD.status <> 'active' AND (SELECT COUNT(*) FROM tenant_members WHERE tenant_id = NEW.tenant_id AND status = 'active') >= 5
BEGIN SELECT RAISE(ABORT, 'MAX_ACCOUNTS_REACHED'); END;
