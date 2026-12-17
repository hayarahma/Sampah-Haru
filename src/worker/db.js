// Helper kecil untuk D1. Semua query bisnis dipanggil lewat helper ini
// supaya filter tenant_id tidak mudah terlewat.

function bind(statement, params) {
  if (!params || params.length === 0) return statement;
  return statement.bind(...params.map((value) => (value === undefined ? null : value)));
}

export async function d1All(db, sql, ...params) {
  const result = await bind(db.prepare(sql), params).all();
  return result.results ?? [];
}

export async function d1Try(db, sql, ...params) {
  try {
    return await d1Run(db, sql, ...params);
  } catch (error) {
    const msg = String(error?.message || error);
    if (/duplicate column name/i.test(msg) || /already exists/i.test(msg)) return { success: true, changes: 0 };
    throw error;
  }
}

const _readyDbs = new WeakSet();
export async function ensureRuntimeSchema(db) {
  if (!db || _readyDbs.has(db)) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS customers (
      tenant_id TEXT NOT NULL, id TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (tenant_id,id), UNIQUE (tenant_id,email),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT)`,
    `CREATE TABLE IF NOT EXISTS customer_sessions (
      tenant_id TEXT NOT NULL, id TEXT NOT NULL, customer_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, revoked_at INTEGER,
      PRIMARY KEY (tenant_id,id),
      FOREIGN KEY (tenant_id,customer_id) REFERENCES customers(tenant_id,id) ON DELETE RESTRICT)`,
    `CREATE TABLE IF NOT EXISTS order_status_history (
      tenant_id TEXT NOT NULL, id TEXT NOT NULL, order_id TEXT NOT NULL,
      from_status TEXT NOT NULL DEFAULT '', to_status TEXT NOT NULL,
      actor_type TEXT NOT NULL DEFAULT 'system', actor_id TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
      PRIMARY KEY (tenant_id,id),
      FOREIGN KEY (tenant_id,order_id) REFERENCES orders(tenant_id,id) ON DELETE RESTRICT)`,
    `CREATE TABLE IF NOT EXISTS order_items (
      tenant_id TEXT NOT NULL, id TEXT NOT NULL, order_id TEXT NOT NULL, product_id TEXT NOT NULL,
      qty INTEGER NOT NULL, options TEXT NOT NULL DEFAULT '', subtotal INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT 0, product_name TEXT NOT NULL DEFAULT '', unit_price INTEGER NOT NULL DEFAULT 0,
      line_total INTEGER NOT NULL DEFAULT 0, hpp_unit INTEGER, hpp_total INTEGER, recipe_snapshot_json TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (tenant_id,id))`,
    `CREATE TABLE IF NOT EXISTS payments (
      tenant_id TEXT NOT NULL, id TEXT NOT NULL, order_id TEXT NOT NULL, method TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'Menunggu', reference TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0, provider TEXT NOT NULL DEFAULT 'dummy', external_id TEXT NOT NULL DEFAULT '',
      raw_status TEXT NOT NULL DEFAULT '', verified_at INTEGER, idempotency_key TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (tenant_id,id))`,
    `CREATE INDEX IF NOT EXISTS idx_customers_tenant_email ON customers(tenant_id,email)`,
    `CREATE INDEX IF NOT EXISTS idx_customer_sessions_lookup ON customer_sessions(tenant_id,customer_id,expires_at)`,
    `CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON order_status_history(tenant_id,order_id,created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_tenant_customer ON orders(tenant_id,customer_id,created_at)`,
    `CREATE TABLE IF NOT EXISTS owner_invites (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permissions TEXT NOT NULL DEFAULT '[]',
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      used_by TEXT,
      revoked_at INTEGER,
      created_at INTEGER NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_invites_code ON owner_invites(code_hash)`,
    `CREATE INDEX IF NOT EXISTS idx_owner_invites_tenant ON owner_invites(tenant_id,expires_at DESC)`,
    `CREATE TABLE IF NOT EXISTS owner_registration_requests (
       id TEXT PRIMARY KEY,
       tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
       name TEXT NOT NULL,
       email TEXT NOT NULL COLLATE NOCASE,
       username TEXT NOT NULL COLLATE NOCASE,
       password_hash TEXT NOT NULL,
       requested_permissions TEXT NOT NULL DEFAULT '[]',
       status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
       reviewed_by TEXT,
       reviewed_at INTEGER,
       review_note TEXT NOT NULL DEFAULT '',
       created_at INTEGER NOT NULL,
       updated_at INTEGER NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_registration_pending_email
       ON owner_registration_requests(tenant_id,email) WHERE status = 'pending'`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_registration_pending_username
       ON owner_registration_requests(tenant_id,username) WHERE status = 'pending'`,
    `CREATE INDEX IF NOT EXISTS idx_owner_registration_tenant_status
       ON owner_registration_requests(tenant_id,status,created_at DESC)`,
  ];
  for (const sql of statements) await d1Try(db, sql);
  const alters = [
    "ALTER TABLE orders ADD COLUMN customer_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'dummy'",
    "ALTER TABLE orders ADD COLUMN payment_external_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN paid_at INTEGER",
    "ALTER TABLE orders ADD COLUMN subtotal INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN hpp_total INTEGER",
    "ALTER TABLE orders ADD COLUMN revenue_total INTEGER",
    "ALTER TABLE orders ADD COLUMN gross_profit INTEGER",
    "ALTER TABLE orders ADD COLUMN inventory_applied_at INTEGER",
    "ALTER TABLE orders ADD COLUMN cancelled_at INTEGER",
    "ALTER TABLE order_items ADD COLUMN product_name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE order_items ADD COLUMN unit_price INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE order_items ADD COLUMN line_total INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE order_items ADD COLUMN hpp_unit INTEGER",
    "ALTER TABLE order_items ADD COLUMN hpp_total INTEGER",
    "ALTER TABLE order_items ADD COLUMN recipe_snapshot_json TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE payments ADD COLUMN provider TEXT NOT NULL DEFAULT 'dummy'",
    "ALTER TABLE payments ADD COLUMN external_id TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE payments ADD COLUMN raw_status TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE payments ADD COLUMN verified_at INTEGER",
    "ALTER TABLE payments ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE ingredients ADD COLUMN cost_per_unit INTEGER",
    "ALTER TABLE products ADD COLUMN cost_price INTEGER",
    "ALTER TABLE tenant_settings ADD COLUMN qris_image_key TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tenant_settings ADD COLUMN qris_merchant_name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tenant_settings ADD COLUMN qris_instructions TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tenant_settings ADD COLUMN qris_enabled INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN payment_proof_key TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_proof_uploaded_at INTEGER",
    "ALTER TABLE orders ADD COLUMN payment_proof_status TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_verified_by TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE orders ADD COLUMN payment_verified_at INTEGER",
    "ALTER TABLE orders ADD COLUMN payment_rejection_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tenant_members ADD COLUMN is_main INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE tenant_members ADD COLUMN permissions TEXT",
    "ALTER TABLE users ADD COLUMN username TEXT",
  ];
  for (const sql of alters) await d1Try(db, sql);
  const postAlterStatements = [
    `CREATE INDEX IF NOT EXISTS idx_tenant_members_main ON tenant_members(tenant_id,is_main,status)`,
    `UPDATE tenant_members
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
     )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_members_one_main ON tenant_members(tenant_id) WHERE is_main = 1 AND status = 'active'`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username COLLATE NOCASE) WHERE username IS NOT NULL AND username != ''`,
    // Akun non-Main Owner yang sudah ada (termasuk akun "owner" lama) diberi
    // akses penuh ke fitur bisnis; pengelolaan akun tetap khusus Main Owner.
    `UPDATE tenant_members
     SET permissions = '["transactions","products","recipes","stock","analysis","restock","reports","settings","menu","flexible"]'
     WHERE permissions IS NULL AND COALESCE(is_main, 0) = 0`,
    // Batas 5 akun aktif per tenant ditegakkan di database.
    `CREATE TRIGGER IF NOT EXISTS trg_tenant_members_max5_insert
     BEFORE INSERT ON tenant_members
     WHEN NEW.status = 'active'
       AND (SELECT COUNT(*) FROM tenant_members WHERE tenant_id = NEW.tenant_id AND status = 'active') >= 5
     BEGIN SELECT RAISE(ABORT, 'MAX_ACCOUNTS_REACHED'); END`,
    `CREATE TRIGGER IF NOT EXISTS trg_tenant_members_max5_update
     BEFORE UPDATE OF status, tenant_id ON tenant_members
     WHEN NEW.status = 'active' AND OLD.status <> 'active'
       AND (SELECT COUNT(*) FROM tenant_members WHERE tenant_id = NEW.tenant_id AND status = 'active') >= 5
     BEGIN SELECT RAISE(ABORT, 'MAX_ACCOUNTS_REACHED'); END`,
  ];
  for (const sql of postAlterStatements) await d1Try(db, sql);
  _readyDbs.add(db);
}

export async function d1First(db, sql, ...params) {
  return (await bind(db.prepare(sql), params).first()) ?? null;
}

export async function d1Run(db, sql, ...params) {
  const result = await bind(db.prepare(sql), params).run();
  return {
    success: result.success !== false,
    changes: result.meta?.changes ?? result.changes ?? 0,
    lastInsertRowid: result.meta?.last_rowid ?? result.lastInsertRowid ?? null,
  };
}

export function d1Statement(db, sql, ...params) {
  return bind(db.prepare(sql), params);
}

export async function d1Batch(db, statements) {
  const prepared = statements.map(({ sql, params = [] }) => d1Statement(db, sql, ...params));
  if (prepared.length === 0) return [];
  return db.batch(prepared);
}

async function findTenantByHost(db, host, platformDomain) {
  if (!host) return null;
  const normalized = String(host).toLowerCase().split(":")[0];
  const byDomain = await d1First(
    db,
    "SELECT id FROM tenants WHERE custom_domain = ? COLLATE NOCASE AND status = 'active'",
    normalized,
  );
  if (byDomain) return byDomain.id;

  const normalizedPlatform = String(platformDomain || "").toLowerCase();
  if (
    normalizedPlatform &&
    normalized.endsWith(`.${normalizedPlatform}`)
  ) {
    const label = normalized.slice(0, -(normalizedPlatform.length + 1)).split(".")[0];
    if (label) {
      const bySlug = await d1First(
        db,
        "SELECT id FROM tenants WHERE slug = ? COLLATE NOCASE AND status = 'active'",
        label,
      );
      if (bySlug) return bySlug.id;
    }
  }
  return null;
}

// Tenant ditentukan dari asal request, bukan dari body/query yang dikirim client.
// Priority: Origin host (Pages/custom domain), Host API, lalu DEFAULT_TENANT_ID.
export async function resolveTenant(request, env) {
  if (!env.DB) return null;
  const origin = request.headers.get("Origin");
  const forwardedHost = request.headers.get("X-Forwarded-Host");
  const urlHost = new URL(request.url).hostname;

  const candidates = [];
  if (origin) {
    try {
      candidates.push(new URL(origin).hostname);
    } catch {
      // Origin bukan URL valid; abaikan.
    }
  }
  if (forwardedHost) candidates.push(forwardedHost);
  candidates.push(urlHost);

  for (const candidate of candidates) {
    const tenantId = await findTenantByHost(env.DB, candidate, env.PLATFORM_DOMAIN);
    if (tenantId) return tenantId;
  }

  const fallback = String(env.DEFAULT_TENANT_ID || "").trim();
  if (fallback) {
    const found = await d1First(
      env.DB,
      "SELECT id FROM tenants WHERE id = ? AND status = 'active'",
      fallback,
    );
    if (found) return found.id;
  }
  return null;
}

function matchesOriginPattern(pattern, origin) {
  if (pattern === origin) return true;
  if (!pattern.includes("*")) return false;
  const regex = pattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^./]+");
  return new RegExp(`^${regex}$`, "i").test(origin);
}

export async function isOriginAllowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;

  const configured = String(env.CORS_ORIGIN || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (
    configured.includes("*") ||
    configured.some((pattern) => matchesOriginPattern(pattern, origin))
  ) {
    return true;
  }
  if (configured.length === 0 && env.STRICT_CORS !== "true") return true;

  let originHost = "";
  try {
    originHost = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }

  if (env.DB) {
    const byDomain = await d1First(
      env.DB,
      "SELECT id FROM tenants WHERE custom_domain = ? COLLATE NOCASE AND status = 'active'",
      originHost,
    );
    if (byDomain) return true;
  }

  const platformDomain = String(env.PLATFORM_DOMAIN || "").toLowerCase();
  if (
    platformDomain &&
    (originHost === platformDomain || originHost.endsWith(`.${platformDomain}`))
  ) {
    return true;
  }
  return false;
}

export async function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = await isOriginAllowed(request, env);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Webhook-Token",
    "Access-Control-Max-Age": "86400",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    Vary: "Origin",
  };
  if (allowed && origin) headers["Access-Control-Allow-Origin"] = origin;
  if (!origin) headers["Access-Control-Allow-Origin"] = "*";
  return headers;
}
