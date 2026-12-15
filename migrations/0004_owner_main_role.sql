-- Additive: mark main owner per tenant (first owner). No destructive changes.
ALTER TABLE tenant_members ADD COLUMN is_main INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_tenant_members_main ON tenant_members(tenant_id, is_main, status);

-- Backfill: earliest active owner per tenant becomes main owner (only where no main set).
UPDATE tenant_members
SET is_main = 1
WHERE rowid IN (
  SELECT tm.rowid
  FROM tenant_members tm
  WHERE tm.status = 'active'
    AND tm.is_main = 0
    AND NOT EXISTS (
      SELECT 1 FROM tenant_members tm2
      WHERE tm2.tenant_id = tm.tenant_id AND tm2.status = 'active' AND tm2.is_main = 1
    )
    AND tm.created_at = (
      SELECT MIN(tm3.created_at) FROM tenant_members tm3
      WHERE tm3.tenant_id = tm.tenant_id AND tm3.status = 'active'
    )
);

-- Enforce at most one active Main Owner per tenant at DB level.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_members_one_main
  ON tenant_members(tenant_id)
  WHERE is_main = 1 AND status = 'active';
