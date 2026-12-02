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

export async function isOriginAllowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;

  const configured = String(env.CORS_ORIGIN || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured.includes("*") || configured.includes(origin)) return true;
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
