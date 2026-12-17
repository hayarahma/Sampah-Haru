-- Additive: permintaan pendaftaran akun Owner/Staff yang menunggu persetujuan
-- Main Owner. Pendaftar TIDAK mendapat user/session aktif sampai disetujui.
-- Tidak ada DROP/DELETE/TRUNCATE pada data bisnis maupun akun yang sudah ada.

CREATE TABLE IF NOT EXISTS owner_registration_requests (
  id                    TEXT PRIMARY KEY,
  tenant_id             TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name                  TEXT NOT NULL,
  email                 TEXT NOT NULL COLLATE NOCASE,
  username              TEXT NOT NULL COLLATE NOCASE,
  password_hash         TEXT NOT NULL,
  requested_permissions TEXT NOT NULL DEFAULT '[]',
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by           TEXT,
  reviewed_at           INTEGER,
  review_note           TEXT NOT NULL DEFAULT '',
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL
);

-- Satu permintaan pending per email/username per tenant. Akun yang ditolak
-- boleh mengajukan lagi, tetapi tidak pernah bisa login sebelum disetujui.
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_registration_pending_email
  ON owner_registration_requests(tenant_id, email)
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_registration_pending_username
  ON owner_registration_requests(tenant_id, username)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_owner_registration_tenant_status
  ON owner_registration_requests(tenant_id, status, created_at DESC);
