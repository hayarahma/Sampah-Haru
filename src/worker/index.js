// Cloudflare Worker API untuk Sampaharu Coffee SaaS.
// Seluruh endpoint lama (/api/*) dipertahankan. Semua query bisnis terikat tenant_id.

import {
  createOwnerToken,
  hashPassword,
  newId,
  randomCode,
  sha256Hex,
  verifyCustomerToken,
  verifyOwnerToken,
  verifyPassword,
} from "./auth.js";
import {
  buildBootstrap,
  loadTenantContext,
  sectionValue,
} from "./bootstrap.js";
import {
  corsHeaders,
  d1All,
  d1Batch,
  d1First,
  d1Run,
  d1Try,
  ensureRuntimeSchema,
  resolveTenant,
} from "./db.js";
import {
  DEFAULT_WHATSAPP_NUMBER,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  receivedStock,
} from "./defaults.js";
import {
  assetUrl,
  buildWhatsappLink,
  parseItems,
  toIngredient,
  toOrder,
  toPageContent,
  toProduct,
  toPurchaseOrder,
  toResellerShipment,
  toTransaction,
} from "./mappers.js";
import { getR2Asset, putR2Asset, scopedAssetKey, putPrivateR2Asset, getPrivateR2Asset } from "./assets.js";

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function json(data, status = 200, cors = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...cors,
    },
  });
}

const CUSTOMER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ALLOWED_ORDER_STATUS = new Set(["Menunggu Pembayaran","Disiapkan Barista","Diproses","Selesai","Batal"]);
const PAID_LIKE = new Set(["Lunas"]);

// Hak akses staf. Main Owner selalu memiliki seluruh hak akses.
const ALL_OWNER_PERMISSIONS = [
  "transactions",
  "products",
  "recipes",
  "stock",
  "analysis",
  "restock",
  "reports",
  "settings",
  "menu",
  "flexible",
];
const DEFAULT_STAFF_PERMISSIONS = [...ALL_OWNER_PERMISSIONS];

function parsePermissions(raw) {
  if (!raw) return [...DEFAULT_STAFF_PERMISSIONS];
  try {
    const parsed = JSON.parse(String(raw));
    if (!Array.isArray(parsed)) return [...DEFAULT_STAFF_PERMISSIONS];
    return parsed.filter((key) => ALL_OWNER_PERMISSIONS.includes(key));
  } catch {
    return [...DEFAULT_STAFF_PERMISSIONS];
  }
}

function sanitizePermissions(value) {
  if (!Array.isArray(value)) return [...DEFAULT_STAFF_PERMISSIONS];
  return [...new Set(value.map((key) => String(key)).filter((key) => ALL_OWNER_PERMISSIONS.includes(key)))];
}

function hasPermission(auth, permission) {
  if (!auth) return false;
  if (auth.member?.is_main) return true;
  return Array.isArray(auth.permissions) && auth.permissions.includes(permission);
}

// Permission yang dibutuhkan sebuah endpoint bisnis. Endpoint yang tidak
// dipetakan (sesi, logout, ubah password, bootstrap, akun) tidak dibatasi di sini.
function requiredPermission(method, path) {
  if (path === "/api/products" && method === "POST") return "products";
  if (/^\/api\/products\/[^/]+$/.test(path) && (method === "PUT" || method === "DELETE")) return "products";
  if (/^\/api\/ingredients\/[^/]+$/.test(path) && method === "PUT") return "stock";
  if (/^\/api\/recipes\/[^/]+$/.test(path) && method === "PUT") return "recipes";
  if (/^\/api\/orders\/[^/]+$/.test(path) && method === "PATCH") return "transactions";
  if (/^\/api\/orders\/[^/]+\/status$/.test(path) && method === "PATCH") return "transactions";
  if (/^\/api\/purchase-orders\/[^/]+$/.test(path) && method === "PATCH") return "restock";
  if (path === "/api/reseller-shipments" && method === "POST") return "restock";
  if (/^\/api\/reseller-shipments\/[^/]+$/.test(path) && method === "PATCH") return "restock";
  if (path === "/api/page-contents" && method === "POST") return "menu";
  if (path === "/api/flex-settings" && method === "PUT") return "flexible";
  // Upload aset dipakai produk, menu, dan pengaturan pembayaran.
  if (path === "/api/assets" && method === "POST") return ["products", "menu", "settings"];
  if (path === "/api/owner/payment-settings" && method === "PUT") return "settings";
  if (/^\/api\/owner\/orders\/[^/]+\/payment-proof$/.test(path) && method === "GET") return "transactions";
  if (/^\/api\/owner\/orders\/[^/]+\/verify-payment$/.test(path) && method === "POST") return "transactions";
  if (path === "/api/owner/reports" && method === "GET") return "reports";
  return null;
}

function permissionError(auth, method, path, cors) {
  const permission = requiredPermission(method, path);
  if (!permission) return null;
  const required = Array.isArray(permission) ? permission : [permission];
  if (required.some((key) => hasPermission(auth, key))) return null;
  return json(
    { error: "Akun Anda tidak memiliki hak akses untuk fitur ini. Hubungi Main Owner." },
    403,
    cors,
  );
}

// R2 hanya dipakai untuk gambar/bukti bayar. Jika binding belum aktif, fitur
// autentikasi, pendaftaran, approval, dan dashboard tetap berjalan normal.
function r2UnavailableError(cors) {
  return json(
    {
      error:
        "Penyimpanan gambar belum tersedia di server (R2 belum diaktifkan). Fitur login, akun, dan transaksi tetap berfungsi; hubungi administrator untuk mengaktifkan upload gambar.",
      code: "R2_UNAVAILABLE",
    },
    503,
    cors,
  );
}



function rawId(value) {
  return String(value ?? "").trim().replace(/^#/, "");
}

async function readJson(request) {
  try {
    return (await request.json()) ?? {};
  } catch {
    return {};
  }
}

async function requireOwner(request, env, tenantId) {
  const secret = String(env.OWNER_SESSION_SECRET || "");
  if (!secret) return null;

  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const claims = await verifyOwnerToken(token, secret);
  if (!claims || claims.tid !== tenantId) return null;

  const session = await d1First(
    env.DB,
    "SELECT * FROM owner_sessions WHERE id = ? AND tenant_id = ? AND user_id = ?",
    claims.jti,
    tenantId,
    claims.uid,
  );
  if (
    !session ||
    session.revoked_at !== null ||
    Number(session.expires_at) <= Date.now()
  ) {
    return null;
  }

  const tenant = await d1First(
    env.DB,
    "SELECT id, status FROM tenants WHERE id = ?",
    tenantId,
  );
  const user = await d1First(
    env.DB,
    "SELECT id, email, username, name, status FROM users WHERE id = ?",
    claims.uid,
  );
  const member = await d1First(
    env.DB,
    "SELECT role, status, COALESCE(is_main, 0) AS is_main, permissions FROM tenant_members WHERE tenant_id = ? AND user_id = ?",
    tenantId,
    claims.uid,
  );

  if (
    !tenant ||
    tenant.status !== "active" ||
    !user ||
    user.status !== "active" ||
    !member ||
    member.status !== "active" ||
    (member.role !== "owner" && member.role !== "admin" && member.role !== "staff")
  ) {
    return null;
  }
  const isMain = Number(member.is_main) === 1;
  return {
    claims,
    session,
    tenant,
    user,
    member,
    isMain,
    permissions: isMain ? [...ALL_OWNER_PERMISSIONS] : parsePermissions(member.permissions),
  };
}

function unauthorized(cors) {
  return json({ error: "Sesi Owner tidak valid. Silakan masuk kembali." }, 401, cors);
}

async function nextOrderId(env, tenantId) {
  const rows = await d1All(
    env.DB,
    "SELECT id FROM orders WHERE tenant_id = ? AND id LIKE 'TRX-%' ORDER BY id DESC",
    tenantId,
  );
  const last = rows.reduce((max, row) => {
    const value = Number(String(row.id).replace("TRX-", ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 48);
  return `TRX-${String(last + 1).padStart(3, "0")}`;
}

async function nextResellerShipmentId(env, tenantId) {
  const rows = await d1All(
    env.DB,
    "SELECT id FROM reseller_shipments WHERE tenant_id = ? AND id LIKE 'RS-%' ORDER BY id DESC",
    tenantId,
  );
  const last = rows.reduce((max, row) => {
    const value = Number(String(row.id).replace("RS-", ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 14);
  return `RS-${String(last + 1).padStart(3, "0")}`;
}

async function deductionStatements(env, tenantId, orderId, items, timeLabel) {
  const deduction = new Map();
  for (const line of items) {
    const rows = await d1All(
      env.DB,
      "SELECT ingredient_id, amount, unit FROM recipes WHERE tenant_id = ? AND product_id = ?",
      tenantId,
      line.productId,
    );
    for (const item of rows) {
      const amount = Number(item.amount) * Number(line.qty);
      const current = deduction.get(item.ingredient_id);
      if (current) current.amount += amount;
      else
        deduction.set(item.ingredient_id, {
          ingredientId: item.ingredient_id,
          amount,
          unit: item.unit,
        });
    }
  }

  const statements = [];
  for (const item of deduction.values()) {
    const id = `SM-${orderId}-${item.ingredientId}`;
    const exists = await d1First(
      env.DB,
      "SELECT id FROM stock_movements WHERE tenant_id = ? AND id = ?",
      tenantId,
      id,
    );
    if (exists) continue;
    statements.push({
      sql: "UPDATE ingredients SET stock = MAX(0, stock - ?) WHERE tenant_id = ? AND id = ?",
      params: [item.amount, tenantId, item.ingredientId],
    });
    statements.push({
      sql: `INSERT INTO stock_movements
        (tenant_id, id, time, ingredient_id, change_amount, source, note)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [
        tenantId,
        id,
        timeLabel,
        item.ingredientId,
        -item.amount,
        `#${orderId}`,
        "Potong stok setelah pembayaran dummy dikonfirmasi",
      ],
    });
  }
  return statements;
}

export default {
  async fetch(request, env) {
    const cors = await corsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return json({ error: "Endpoint tidak ditemukan." }, 404, cors);
    }

    try {
      await ensureRuntimeSchema(env.DB);
      const tenantId = await resolveTenant(request, env);
      if (!tenantId) {
        return json({ error: "Tenant tidak dikenal." }, 404, cors);
      }
      const context = await loadTenantContext(env, tenantId);
      const path = url.pathname;
      const method = request.method;
      const db = env.DB;

      // Aset R2. Path tenant harus sama dengan tenant request.
      const assetMatch = path.match(/^\/api\/assets\/([^/]+)\/(.+)$/);
      if (assetMatch && method === "GET") {
        const pathTenant = decodeURIComponent(assetMatch[1]);
        if (pathTenant !== tenantId) {
          return json({ error: "Aset tidak ditemukan." }, 404, cors);
        }
        const rawKey = decodeURIComponent(assetMatch[2]);
        if (rawKey.includes('/private/')) {
          return json({ error: "Aset tidak ditemukan." }, 404, cors);
        }
        if (!env.ASSETS) return r2UnavailableError(cors);
        const object = await getR2Asset(env, tenantId, rawKey, { allowPrivate: false });
        if (!object) return json({ error: "Aset tidak ditemukan." }, 404, cors);
        return new Response(object.body, {
          headers: {
            "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
            "Cache-Control": "public, max-age=31536000, immutable",
            ...cors,
          },
        });
      }

      async function ownerCount() {
        const row = await d1First(
          db,
          `SELECT COUNT(*) AS count
           FROM tenant_members tm
           JOIN users u ON u.id = tm.user_id
           WHERE tm.tenant_id = ? AND tm.status = 'active' AND u.status = 'active'`,
          tenantId,
        );
        return Number(row?.count ?? 0);
      }

      function normalizeEmail(value) {
        return String(value ?? "").trim().toLowerCase();
      }

      function normalizeUsername(value) {
        return String(value ?? "").trim().toLowerCase();
      }

      function validUsername(username) {
        return /^[a-z0-9._-]{3,32}$/.test(username);
      }

      // Pendaftaran publik Owner default MATI. Akun Owner/Staff dibuat oleh
      // Main Owner (menu Akun Owner / undangan) atau scripts/create-owner.mjs.
      function publicOwnerRegistrationEnabled() {
        return String(env.OWNER_PUBLIC_REGISTRATION || "").toLowerCase() === "true";
      }

      function validEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      }
      function normalizePhone(value) {
        return String(value||'').replace(/\D/g,'').replace(/^0/,'62');
      }

      async function ownerState(auth) {
        const rows = await d1All(
          db,
          `SELECT tm.user_id AS id, u.email, u.username, u.name, tm.role, tm.status, tm.created_at,
                  COALESCE(tm.is_main, 0) AS is_main, tm.permissions
           FROM tenant_members tm
           JOIN users u ON u.id = tm.user_id
           WHERE tm.tenant_id = ? AND u.status = 'active'
           ORDER BY COALESCE(tm.is_main,0) DESC, tm.created_at ASC, u.email ASC`,
          tenantId,
        );
        const activeRows = rows.filter((r) => r.status === "active");
        const inactiveRows = rows.filter((r) => r.status !== "active");
        // Fallback: if no main flag set (legacy DB), treat earliest active member as main.
        const hasMain = activeRows.some((r) => Number(r.is_main) === 1);
        const normalizedActive = activeRows.map((r, idx) => ({
          ...r,
          is_main: hasMain ? Number(r.is_main) : (idx === 0 ? 1 : 0),
        }));
        const activeCount = normalizedActive.length;
        const current = normalizedActive.find((r) => r.id === (auth?.user?.id ?? ""));
        return {
          canRegister: activeCount < 5,
          maxOwners: 5,
          activeCount,
          slotsLeft: Math.max(0, 5 - activeCount),
          currentUserId: auth?.user?.id ?? null,
          currentIsMain: Boolean(current?.is_main),
          owners: normalizedActive.map((row) => ({
            id: row.id,
            email: row.email,
            username: row.username ?? "",
            name: row.name ?? "",
            role: row.is_main ? "main_owner" : "staff",
            status: "active",
            isMain: Boolean(row.is_main),
            permissions: row.is_main ? [...ALL_OWNER_PERMISSIONS] : parsePermissions(row.permissions),
            createdAt: row.created_at,
            isCurrent: row.id === (auth?.user?.id ?? ""),
          })),
          inactiveOwners: inactiveRows.map((row) => ({
            id: row.id,
            email: row.email,
            username: row.username ?? "",
            name: row.name ?? "",
            role: "staff",
            status: row.status,
            isMain: false,
            permissions: parsePermissions(row.permissions),
            createdAt: row.created_at,
            isCurrent: false,
          })),
        };
      }

      async function requireMainOwner(request, env, tenantId) {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return { auth: null, error: unauthorized(cors) };
        const state = await ownerState(auth);
        if (!state.currentIsMain) {
          return { auth: null, error: json({ error: "Hanya Main Owner yang dapat mengelola akun." }, 403, cors) };
        }
        return { auth, state, error: null };
      }

      async function createSessionToken(user, member, secret) {
        const jti = newId();
        const exp = Date.now() + TOKEN_TTL_MS;
        await d1Run(
          db,
          `INSERT INTO owner_sessions (id, tenant_id, user_id, expires_at, revoked_at, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`,
          jti,
          tenantId,
          user.id,
          exp,
          Date.now(),
        );
        return createOwnerToken(
          { v: 2, uid: user.id, tid: tenantId, role: member.role, exp, jti },
          secret,
        );
      }

      async function createCustomerSessionToken(customer, secret) {
        const jti = newId();
        const exp = Date.now() + CUSTOMER_TOKEN_TTL_MS;
        await d1Run(
          db,
          `INSERT INTO customer_sessions (id, tenant_id, customer_id, expires_at, revoked_at, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`,
          jti, tenantId, customer.id, exp, Date.now(),
        );
        return createOwnerToken({ v: 3, kind: "customer", cid: customer.id, tid: tenantId, exp, jti }, secret);
      }

      async function requireCustomer(request) {
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return null;
        const header = request.headers.get("Authorization") || "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : "";
        const claims = await verifyCustomerToken(token, secret);
        if (!claims || claims.tid !== tenantId || claims.kind !== "customer") return null;
        const session = await d1First(db, "SELECT * FROM customer_sessions WHERE tenant_id=? AND id=? AND customer_id=?", tenantId, claims.jti, claims.cid);
        if (!session || session.revoked_at !== null || Number(session.expires_at) <= Date.now()) return null;
        const customer = await d1First(db, "SELECT * FROM customers WHERE tenant_id=? AND id=? AND status='active'", tenantId, claims.cid);
        if (!customer) return null;
        return { claims, session, customer };
      }

      async function logOrderStatus(orderId, fromStatus, toStatus, actorType, actorId, note = "") {
        await d1Run(db,
          `INSERT INTO order_status_history (tenant_id,id,order_id,from_status,to_status,actor_type,actor_id,note,created_at)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          tenantId, newId("osh-"), rawId(orderId), String(fromStatus||""), String(toStatus||""), actorType, String(actorId||""), String(note||""), Date.now());
      }

      async function computeHppForItems(items) {
        // Returns { hppTotal, perLine } using current recipe+ingredient cost; caller snapshots result.
        let hppTotal = 0;
        const perLine = [];
        for (const line of items) {
          const recipeRows = await d1All(db,
            `SELECT r.ingredient_id, r.amount, r.unit, i.name, i.cost_per_unit
             FROM recipes r LEFT JOIN ingredients i ON i.tenant_id=r.tenant_id AND i.id=r.ingredient_id
             WHERE r.tenant_id=? AND r.product_id=?`, tenantId, line.productId);
          let unitHpp = 0;
          const snapshot = recipeRows.map(r => {
            const amount = Number(r.amount||0);
            const cost = Number(r.cost_per_unit ?? 0);
            const lineCost = amount * cost;
            unitHpp += lineCost;
            return { ingredientId: r.ingredient_id, name: r.name || r.ingredient_id, amount, unit: r.unit, costPerUnit: r.cost_per_unit ?? null, lineCost };
          });
          const lineHpp = unitHpp * Number(line.qty||0);
          // if no recipe/cost info, hpp is null (unknown) rather than fake zero
          const hasRecipe = recipeRows.length > 0;
          const hasCost = recipeRows.some(r => r.cost_per_unit !== null && r.cost_per_unit !== undefined);
          const finalUnit = (hasRecipe && hasCost) ? unitHpp : null;
          const finalLine = (hasRecipe && hasCost) ? lineHpp : null;
          if (finalLine != null) hppTotal += finalLine;
          perLine.push({ productId: line.productId, qty: Number(line.qty||0), hppUnit: finalUnit, hppTotal: finalLine, recipeSnapshot: snapshot, hasRecipe, hasCost });
        }
        const anyKnown = perLine.some(p => p.hppTotal != null);
        return { hppTotal: anyKnown ? hppTotal : null, perLine, incomplete: perLine.some(p => !p.hasRecipe || !p.hasCost) };
      }

      async function applyInventoryDeduction(orderId, items, timeLabel) {
        // idempotent: stock_movements primary key prevents double insert; we also mark order.
        const statements = [];
        for (const line of items) {
          const recipeRows = await d1All(db,
            "SELECT ingredient_id, amount, unit FROM recipes WHERE tenant_id=? AND product_id=?", tenantId, line.productId);
          for (const item of recipeRows) {
            const amount = Number(item.amount) * Number(line.qty);
            const moveId = `SM-${rawId(orderId)}-${item.ingredient_id}`;
            const exists = await d1First(db, "SELECT id FROM stock_movements WHERE tenant_id=? AND id=?", tenantId, moveId);
            if (exists) continue;
            statements.push({ sql: "UPDATE ingredients SET stock = MAX(0, stock - ?) WHERE tenant_id=? AND id=?", params: [amount, tenantId, item.ingredient_id] });
            statements.push({ sql: `INSERT INTO stock_movements (tenant_id,id,time,ingredient_id,change_amount,source,note) VALUES (?,?,?,?,?,?,?)`,
              params: [tenantId, moveId, timeLabel, item.ingredient_id, -amount, `#${rawId(orderId)}`, "Potong stok otomatis setelah pembayaran lunas (berdasarkan resep)"] });
          }
        }
        if (statements.length) await d1Batch(db, statements);
        await d1Try(db, "UPDATE orders SET inventory_applied_at=? WHERE tenant_id=? AND id=? AND inventory_applied_at IS NULL", Date.now(), tenantId, rawId(orderId));
        return statements.length > 0;
      }

      async function restockInventoryForCancellation(orderId, items, timeLabel) {
        const statements = [];
        for (const line of items) {
          const recipeRows = await d1All(db,
            "SELECT ingredient_id, amount, unit FROM recipes WHERE tenant_id=? AND product_id=?", tenantId, line.productId);
          for (const item of recipeRows) {
            const amount = Number(item.amount) * Number(line.qty);
            const moveId = `SM-CANCEL-${rawId(orderId)}-${item.ingredient_id}`;
            const exists = await d1First(db, "SELECT id FROM stock_movements WHERE tenant_id=? AND id=?", tenantId, moveId);
            if (exists) continue;
            // only restock if deduction happened
            const deducted = await d1First(db, "SELECT id FROM stock_movements WHERE tenant_id=? AND id=?", tenantId, `SM-${rawId(orderId)}-${item.ingredient_id}`);
            if (!deducted) continue;
            statements.push({ sql: "UPDATE ingredients SET stock = stock + ? WHERE tenant_id=? AND id=?", params: [amount, tenantId, item.ingredient_id] });
            statements.push({ sql: `INSERT INTO stock_movements (tenant_id,id,time,ingredient_id,change_amount,source,note) VALUES (?,?,?,?,?,?,?)`,
              params: [tenantId, moveId, timeLabel, item.ingredient_id, amount, `#${rawId(orderId)}`, "Pengembalian stok karena pesanan dibatalkan setelah stok dipotong"] });
          }
        }
        if (statements.length) await d1Batch(db, statements);
        return statements.length > 0;
      }

      // 1. Health
      if (path === "/api/health" && method === "GET") {
        return json({
          ok: true,
          database: "D1",
          paymentMode: context.settings.paymentMode,
          demoOwner: false,
          ownerCount: await ownerCount(),
        }, 200, cors);
      }

      // Public payment settings (QRIS) for tenant
      if (path === "/api/payment-settings" && method === "GET") {
        const s = await d1First(db, "SELECT * FROM tenant_settings WHERE tenant_id=?", tenantId);
        const key = s?.qris_image_key || "";
        return json({
          paymentSettings: {
            qrisEnabled: Boolean(s?.qris_enabled),
            qrisMerchantName: s?.qris_merchant_name || "",
            qrisInstructions: s?.qris_instructions || "Scan QRIS, bayar sesuai total, lalu unggah bukti transfer.",
            qrisImageUrl: key ? assetUrl(tenantId, key) : "",
            paymentMode: s?.payment_mode || context.settings.paymentMode || "manual_qris",
          }
        }, 200, cors);
      }

      // --- Customer auth (tenant-scoped, stored in D1) ---
      if (path === "/api/customer/register" && method === "POST") {
        const body = await readJson(request);
        const email = normalizeEmail(body.email);
        const password = String(body.password ?? "");
        const name = String(body.name ?? "").trim();
        const phone = String(body.phone ?? "").trim();
        if (!name) return json({ error: "Nama wajib diisi." }, 400, cors);
        if (!validEmail(email)) return json({ error: "Email tidak valid." }, 400, cors);
        if (password.length < 8) return json({ error: "Kata sandi minimal 8 karakter." }, 400, cors);
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        const exists = await d1First(db, "SELECT id FROM customers WHERE tenant_id=? AND email=? COLLATE NOCASE", tenantId, email);
        if (exists) return json({ error: "Email sudah terdaftar. Silakan masuk." }, 409, cors);
        const id = newId("cus-");
        const passwordHash = await hashPassword(password);
        const now = Date.now();
        await d1Run(db, `INSERT INTO customers (tenant_id,id,email,password_hash,name,phone,status,created_at,updated_at) VALUES (?,?,?,?,?,?, 'active',?,?)`,
          tenantId, id, email, passwordHash, name, phone, now, now);
        const customer = { id, email, name, phone };
        const token = await createCustomerSessionToken(customer, secret);
        return json({ token, customer }, 201, cors);
      }

      if (path === "/api/customer/login" && method === "POST") {
        const body = await readJson(request);
        const email = normalizeEmail(body.email);
        const password = String(body.password ?? "");
        if (!email || !password) return json({ error: "Email dan kata sandi wajib diisi." }, 400, cors);
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        const row = await d1First(db, "SELECT * FROM customers WHERE tenant_id=? AND email=? COLLATE NOCASE AND status='active'", tenantId, email);
        if (!row || !(await verifyPassword(password, row.password_hash))) {
          return json({ error: "Email atau kata sandi tidak valid." }, 401, cors);
        }
        const customer = { id: row.id, email: row.email, name: row.name, phone: row.phone };
        const token = await createCustomerSessionToken(customer, secret);
        return json({ token, customer }, 200, cors);
      }

      if (path === "/api/customer/session" && method === "GET") {
        const auth = await requireCustomer(request);
        if (!auth) return json({ error: "Sesi customer tidak valid." }, 401, cors);
        const c = auth.customer;
        return json({ customer: { id: c.id, email: c.email, name: c.name, phone: c.phone } }, 200, cors);
      }

      if (path === "/api/customer/logout" && method === "POST") {
        const auth = await requireCustomer(request);
        if (auth) {
          await d1Run(db, "UPDATE customer_sessions SET revoked_at=? WHERE tenant_id=? AND id=? AND revoked_at IS NULL", Date.now(), tenantId, auth.session.id);
        }
        return json({ ok: true }, 200, cors);
      }

      // Customer's own orders (server-side scoped)
      if (path === "/api/customer/orders" && method === "GET") {
        const auth = await requireCustomer(request);
        if (!auth) return json({ error: "Sesi customer tidak valid." }, 401, cors);
        const rows = await d1All(db, "SELECT * FROM orders WHERE tenant_id=? AND customer_id=? ORDER BY created_at DESC, id DESC", tenantId, auth.customer.id);
        return json({ orders: rows.map((row) => toOrder(row, tenantId)) }, 200, cors);
      }

      // 2. Login Owner (email atau username)
      if (path === "/api/owner/login" && method === "POST") {
        const body = await readJson(request);
        const rawIdentifier = String(body.identifier ?? body.email ?? body.username ?? "").trim();
        const password = String(body.password ?? "");
        if (!rawIdentifier || !password) {
          return json({ error: "Email/username dan kata sandi wajib diisi." }, 400, cors);
        }
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) {
          return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        }

        const usingEmail = rawIdentifier.includes("@");
        const user = usingEmail
          ? await d1First(db, "SELECT * FROM users WHERE email = ? COLLATE NOCASE", normalizeEmail(rawIdentifier))
          : await d1First(db, "SELECT * FROM users WHERE username = ? COLLATE NOCASE", normalizeUsername(rawIdentifier));
        if (!user) {
          // Akun pending/rejected memang belum punya baris users; beri pesan yang
          // jelas tanpa memberi session dan tanpa membocorkan data pendaftar lain.
          const requestRow = await d1First(
            db,
            `SELECT status FROM owner_registration_requests
             WHERE tenant_id = ? AND status IN ('pending', 'rejected')
               AND (email = ? OR username = ?)
             ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 1`,
            tenantId,
            usingEmail ? normalizeEmail(rawIdentifier) : rawIdentifier,
            normalizeUsername(rawIdentifier),
          );
          if (requestRow?.status === "pending") {
            return json({ error: "Pendaftaran masih menunggu persetujuan Main Owner." }, 403, cors);
          }
          if (requestRow?.status === "rejected") {
            return json({ error: "Pendaftaran ditolak oleh Main Owner. Hubungi Main Owner untuk informasi lebih lanjut." }, 403, cors);
          }
          return json({ error: usingEmail ? "Email belum terdaftar." : "Username belum terdaftar." }, 404, cors);
        }
        if (user.status !== "active") {
          return json({ error: "Akun dinonaktifkan. Hubungi Main Owner." }, 403, cors);
        }
        if (!(await verifyPassword(password, user.password_hash))) {
          return json({ error: "Kata sandi salah." }, 401, cors);
        }

        const member = await d1First(
          db,
          "SELECT *, COALESCE(is_main, 0) AS is_main FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND role IN ('owner','admin','staff')",
          tenantId,
          user.id,
        );
        if (!member || member.status !== "active") {
          return json({ error: "Akun dinonaktifkan atau tidak memiliki akses ke portal ini. Hubungi Main Owner." }, 403, cors);
        }
        const tenant = await d1First(
          db,
          "SELECT id FROM tenants WHERE id = ? AND status = 'active'",
          tenantId,
        );
        if (!tenant) return json({ error: "Tenant tidak aktif." }, 403, cors);

        const isMain = Number(member.is_main) === 1;
        const permissions = isMain ? [...ALL_OWNER_PERMISSIONS] : parsePermissions(member.permissions);
        const state = await ownerState({ user });
        const token = await createSessionToken(user, member, secret);
        return json({
          token,
          demo: false,
          id: user.id,
          email: user.email,
          username: user.username ?? "",
          name: user.name ?? "",
          role: isMain ? "main_owner" : "staff",
          isMain: state.currentIsMain || isMain,
          permissions,
        }, 200, cors);
      }

      // 2b. Status pendaftaran Owner. Pendaftaran publik menghasilkan permintaan
      // yang harus disetujui Main Owner; tidak pernah langsung menjadi akun aktif.
      if (path === "/api/owner/registration-status" && method === "GET") {
        const count = await ownerCount();
        const publicRegistration = publicOwnerRegistrationEnabled();
        const pendingRow = await d1First(
          db,
          "SELECT COUNT(*) AS count FROM owner_registration_requests WHERE tenant_id = ? AND status = 'pending'",
          tenantId,
        );
        return json({
          publicRegistration,
          approvalRequired: true,
          adminManaged: true,
          inviteRequired: false,
          canRegister: publicRegistration && count < 5,
          maxOwners: 5,
          activeCount: count,
          slotsLeft: Math.max(0, 5 - count),
          hasOwner: count > 0,
          pendingCount: Number(pendingRow?.count ?? 0),
        }, 200, cors);
      }

      async function registerOwnerAccount({ email, password, name }, { allowWhenHasOwners }) {
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return { status: 500, body: { error: "Autentikasi belum dikonfigurasi." } };
        const cleanName = String(name || "").trim();
        if (!cleanName) return { status: 400, body: { error: "Nama wajib diisi." } };
        if (!validEmail(email)) return { status: 400, body: { error: "Email tidak valid." } };
        if (password.length < 8) return { status: 400, body: { error: "Kata sandi minimal 8 karakter." } };

        const existingUser = await d1First(db, "SELECT * FROM users WHERE email = ? COLLATE NOCASE", email);
        let existingMember = null;
        if (existingUser) {
          existingMember = await d1First(db, "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ?", tenantId, existingUser.id);
          if (existingMember?.status === "active") {
            return { status: 409, body: { error: "Email ini sudah terdaftar sebagai Owner aktif." } };
          }
          if (!(await verifyPassword(password, existingUser.password_hash))) {
            return { status: 409, body: { error: "Email ini sudah terdaftar. Gunakan kata sandi akun tersebut atau email lain." } };
          }
        }

        const count = await ownerCount();
        if (!allowWhenHasOwners && count > 0) {
          return { status: 409, body: { error: "Akun Owner sudah terdaftar. Silakan masuk." } };
        }
        if (count >= 5) {
          return { status: 409, body: { error: "Kuota akun Owner sudah penuh (maksimal 5 akun aktif)." } };
        }

        const userId = existingUser?.id || newId("usr-");
        const passwordHash = await hashPassword(password);
        const now = Date.now();

        if (existingUser) {
          await d1Run(db, "UPDATE users SET password_hash = ?, name = COALESCE(NULLIF(?, ''), name), status = 'active' WHERE id = ?", passwordHash, cleanName, userId);
        } else {
          try {
            await d1Run(
              db,
              `INSERT INTO users (id, email, password_hash, name, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)`,
              userId, email, passwordHash, cleanName, now,
            );
          } catch (err) {
            if (/UNIQUE/i.test(String(err?.message || err))) {
              return { status: 409, body: { error: "Email ini sudah terdaftar sebagai Owner aktif." } };
            }
            throw err;
          }
        }

        const firstOnlyGuard = allowWhenHasOwners
          ? "1 = 1"
          : `NOT EXISTS (
               SELECT 1 FROM tenant_members tm_any
               JOIN users u_any ON u_any.id = tm_any.user_id
               WHERE tm_any.tenant_id = ? AND tm_any.status = 'active' AND u_any.status = 'active'
             )`;

        let membershipResult = { changes: 0 };
        try {
          if (existingMember) {
            const params = [
              now, tenantId, tenantId, userId, tenantId,
              ...(allowWhenHasOwners ? [] : [tenantId]),
            ];
            membershipResult = await d1Run(
              db,
              `UPDATE tenant_members
               SET role = 'owner',
                   status = 'active',
                   created_at = ?,
                   is_main = CASE
                     WHEN NOT EXISTS (
                       SELECT 1 FROM tenant_members tm_a
                       JOIN users u_a ON u_a.id = tm_a.user_id
                       WHERE tm_a.tenant_id = ? AND tm_a.status = 'active' AND u_a.status = 'active'
                     ) THEN 1
                     ELSE 0
                   END
               WHERE tenant_id = ? AND user_id = ? AND status != 'active'
                 AND (
                   SELECT COUNT(*) FROM tenant_members tm_cnt
                   JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                   WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
                 ) < 5
                 AND ${firstOnlyGuard}`,
              ...params,
            );
          } else {
            const params = [
              tenantId, userId, now, tenantId, tenantId, tenantId, userId,
              ...(allowWhenHasOwners ? [] : [tenantId]),
            ];
            membershipResult = await d1Run(
              db,
              `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main)
               SELECT ?, ?, 'owner', 'active', ?,
                 CASE
                   WHEN NOT EXISTS (
                     SELECT 1 FROM tenant_members tm_a
                     JOIN users u_a ON u_a.id = tm_a.user_id
                     WHERE tm_a.tenant_id = ? AND tm_a.status = 'active' AND u_a.status = 'active'
                   ) THEN 1
                   ELSE 0
                 END
               WHERE (
                 SELECT COUNT(*) FROM tenant_members tm_cnt
                 JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                 WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
               ) < 5
                 AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND status = 'active')
                 AND ${firstOnlyGuard}`,
              ...params,
            );
          }
        } catch (err) {
          if (/UNIQUE/i.test(String(err?.message || err))) {
            // Concurrent race on unique main owner index: retry safely as non-main if slot still < 5
            if (allowWhenHasOwners && !existingMember) {
              membershipResult = await d1Run(
                db,
                `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main)
                 SELECT ?, ?, 'owner', 'active', ?, 0
                 WHERE (
                   SELECT COUNT(*) FROM tenant_members tm_cnt
                   JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                   WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
                 ) < 5
                   AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND status = 'active')`,
                tenantId, userId, now, tenantId, tenantId, userId,
              );
            } else {
              membershipResult = { changes: 0 };
            }
          } else if (/MAX_ACCOUNTS_REACHED/i.test(String(err?.message || err))) {
            // Trigger D1 menolak akun ke-6 saat ada pendaftaran bersamaan.
            membershipResult = { changes: 0 };
          } else {
            throw err;
          }
        }

        if (!membershipResult.changes) {
          if (!existingUser) {
            await d1Run(db, "DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE user_id = ?)", userId, userId);
          }
          const after = await d1First(db, "SELECT status FROM tenant_members WHERE tenant_id=? AND user_id=?", tenantId, userId);
          if (after?.status === "active") return { status: 409, body: { error: "Email ini sudah terdaftar sebagai Owner aktif." } };
          if (!allowWhenHasOwners && (await ownerCount()) > 0) {
            return { status: 409, body: { error: "Akun Owner sudah terdaftar. Silakan masuk." } };
          }
          return { status: 409, body: { error: "Kuota akun Owner sudah penuh (maksimal 5 akun aktif)." } };
        }

        const storedMember = await d1First(
          db,
          "SELECT COALESCE(is_main, 0) AS is_main FROM tenant_members WHERE tenant_id = ? AND user_id = ?",
          tenantId,
          userId,
        );
        const isMain = Number(storedMember?.is_main) === 1;

        await d1Run(db, `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
          newId("log-"), tenantId, userId, isMain ? 'owner.registered_main' : 'owner.registered', userId, now);

        const member = { role: "owner" };
        const user = { id: userId, email };
        const token = await createSessionToken(user, member, secret);
        return { status: 201, body: { token, demo: false, email, name: cleanName, isMain } };
      }

      // 2c. Daftar Owner pertama (kompatibilitas) - hanya jika pendaftaran publik diaktifkan
      if (path === "/api/owner/register-first" && method === "POST") {
        if (!publicOwnerRegistrationEnabled()) {
          return json({ error: "Pendaftaran publik Owner dinonaktifkan. Akun Owner hanya dibuat oleh Main Owner melalui menu Akun Owner." }, 403, cors);
        }
        const body = await readJson(request);
        const result = await registerOwnerAccount({
          email: normalizeEmail(body.email),
          password: String(body.password ?? ""),
          name: String(body.name ?? "Owner").trim() || "Owner",
        }, { allowWhenHasOwners: false });
        return json(result.body, result.status, cors);
      }

      // 2d. Permintaan pendaftaran publik. Pendaftar belum menjadi user/tenant
      // member dan TIDAK mendapat token; Main Owner yang akan menyetujui.
      if ((path === "/api/owner/register" || path === "/api/owner/register-request") && method === "POST") {
        if (!publicOwnerRegistrationEnabled()) {
          return json({ error: "Pendaftaran publik dinonaktifkan. Hubungi Main Owner untuk mendapatkan akses." }, 403, cors);
        }
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        const body = await readJson(request);
        const email = normalizeEmail(body.email);
        const username = normalizeUsername(body.username);
        const password = String(body.password ?? "");
        const name = String(body.name ?? "").trim();
        if (!name) return json({ error: "Nama lengkap wajib diisi." }, 400, cors);
        if (!validEmail(email)) return json({ error: "Format email tidak valid." }, 400, cors);
        if (!username) return json({ error: "Username wajib diisi." }, 400, cors);
        if (!validUsername(username)) {
          return json({ error: "Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip." }, 400, cors);
        }
        if (password.length < 8) return json({ error: "Kata sandi minimal 8 karakter." }, 400, cors);

        if ((await ownerCount()) >= 5) {
          return json({ error: "Kuota akun aktif sudah penuh (maksimal 5 akun termasuk Main Owner). Hubungi Main Owner." }, 409, cors);
        }
        const existingAccount = await d1First(
          db,
          "SELECT id FROM users WHERE email = ? OR username = ?",
          email,
          username,
        );
        if (existingAccount) {
          return json({ error: "Email atau username sudah terdaftar. Silakan masuk." }, 409, cors);
        }
        const pending = await d1First(
          db,
          `SELECT id FROM owner_registration_requests
           WHERE tenant_id = ? AND status = 'pending' AND (email = ? OR username = ?)`,
          tenantId, email, username,
        );
        if (pending) {
          return json({ error: "Permintaan pendaftaran dengan email/username ini masih menunggu persetujuan Main Owner." }, 409, cors);
        }

        const now = Date.now();
        const id = newId("reg-");
        const passwordHash = await hashPassword(password);
        try {
          await d1Run(
            db,
            `INSERT INTO owner_registration_requests
             (id, tenant_id, name, email, username, password_hash, requested_permissions, status, review_note, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, '[]', 'pending', '', ?, ?)`,
            id, tenantId, name, email, username, passwordHash, now, now,
          );
        } catch (err) {
          if (/UNIQUE/i.test(String(err?.message || err))) {
            return json({ error: "Permintaan pendaftaran dengan email/username ini sudah ada." }, 409, cors);
          }
          throw err;
        }
        await d1Run(
          db,
          `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
           VALUES (?, ?, NULL, 'owner.registration_requested', ?, ?)`,
          newId("log-"), tenantId, id, now,
        );
        return json({
          ok: true,
          status: "pending",
          message: "Pendaftaran diterima. Menunggu persetujuan Main Owner sebelum dapat login.",
        }, 201, cors);
      }

      // 3. Sesi Owner + logout pencabutan token
      if (path === "/api/owner/session" && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const state = await ownerState(auth);
        return json({
          ok: true,
          demo: false,
          id: auth.user.id,
          email: auth.user.email,
          username: auth.user.username ?? "",
          name: auth.user.name ?? "",
          role: state.currentIsMain ? "main_owner" : "staff",
          isMain: state.currentIsMain,
          permissions: auth.permissions,
        }, 200, cors);
      }
      if (path === "/api/owner/logout" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        await d1Run(
          db,
          "UPDATE owner_sessions SET revoked_at = ? WHERE id = ? AND tenant_id = ? AND revoked_at IS NULL",
          Date.now(),
          auth.claims.jti,
          tenantId,
        );
        return json({ ok: true }, 200, cors);
      }

      // 3b. Kelola akun tenant (maks 5, khusus Main Owner)
      if (path === "/api/owner/accounts" && method === "GET") {
        const { state, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        return json(state, 200, cors);
      }

      if (path === "/api/owner/accounts" && method === "POST") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const body = await readJson(request);
        if (body.role !== undefined && String(body.role) !== "staff") {
          return json({ error: "Akun baru hanya dapat dibuat sebagai Staff. Main Owner tidak dapat ditambahkan." }, 400, cors);
        }
        const email = normalizeEmail(body.email);
        const username = normalizeUsername(body.username);
        const password = String(body.password ?? "");
        const name = String(body.name ?? "").trim();
        const permissions = sanitizePermissions(body.permissions);
        if (!name) return json({ error: "Nama wajib diisi." }, 400, cors);
        if (!validEmail(email)) return json({ error: "Email tidak valid." }, 400, cors);
        if (username && !validUsername(username)) {
          return json({ error: "Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip." }, 400, cors);
        }
        if (password.length < 8) return json({ error: "Kata sandi minimal 8 karakter." }, 400, cors);

        const count = await ownerCount();
        if (count >= 5) {
          return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif: 1 Main Owner + 4 Staff)." }, 409, cors);
        }

        if (username) {
          const usernameConflict = await d1First(db, "SELECT id FROM users WHERE username = ? COLLATE NOCASE", username);
          if (usernameConflict) return json({ error: "Username sudah digunakan akun lain." }, 409, cors);
        }

        const existingUser = await d1First(db, "SELECT * FROM users WHERE email = ? COLLATE NOCASE", email);
        let existingMember = null;
        if (existingUser) {
          existingMember = await d1First(db, "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ?", tenantId, existingUser.id);
          if (existingMember?.status === "active") return json({ error: "Email ini sudah terdaftar sebagai akun aktif." }, 409, cors);
          if (!(await verifyPassword(password, existingUser.password_hash))) {
            return json({ error: "Email ini sudah terdaftar. Gunakan kata sandi akun tersebut atau email lain." }, 409, cors);
          }
        }

        const userId = existingUser?.id || newId("usr-");
        const passwordHash = await hashPassword(password);
        const now = Date.now();
        if (existingUser) {
          await d1Run(
            db,
            "UPDATE users SET password_hash = ?, name = COALESCE(NULLIF(?, ''), name), username = COALESCE(NULLIF(?, ''), username), status = 'active' WHERE id = ?",
            passwordHash, name, username, userId,
          );
        } else {
          try {
            await d1Run(
              db,
              `INSERT INTO users (id, email, username, password_hash, name, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
              userId, email, username || null, passwordHash, name, now,
            );
          } catch (err) {
            if (/UNIQUE/i.test(String(err?.message || err))) {
              return json({ error: "Email atau username sudah digunakan akun lain." }, 409, cors);
            }
            throw err;
          }
        }
        let inserted = { changes: 0 };
        try {
          if (existingMember) {
            inserted = await d1Run(
              db,
              `UPDATE tenant_members
               SET role = 'staff', status = 'active', created_at = ?, is_main = 0, permissions = ?
               WHERE tenant_id = ? AND user_id = ? AND status != 'active'
                 AND (
                   SELECT COUNT(*) FROM tenant_members tm_cnt
                   JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                   WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
                 ) < 5`,
              now, JSON.stringify(permissions), tenantId, userId, tenantId,
            );
          } else {
            inserted = await d1Run(db,
              `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main, permissions)
               SELECT ?, ?, 'staff', 'active', ?, 0, ?
               WHERE (
                 SELECT COUNT(*) FROM tenant_members tm_cnt
                 JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                 WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
               ) < 5
                 AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND status = 'active')`,
              tenantId, userId, now, JSON.stringify(permissions), tenantId, tenantId, userId);
          }
        } catch (err) {
          // Dua request bersamaan: trigger D1 memblokir akun ke-6.
          if (/MAX_ACCOUNTS_REACHED/i.test(String(err?.message || err))) inserted = { changes: 0 };
          else throw err;
        }
        if (!inserted.changes) {
          if (!existingUser) {
            await d1Run(db, "DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE user_id = ?)", userId, userId);
          }
          return json({ error: "Kapasitas akun sudah penuh atau akun sudah aktif." }, 409, cors);
        }
        await d1Run(db, `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at) VALUES (?, ?, ?, 'owner.created', ?, ?)`,
          newId("log-"), tenantId, auth.user.id, userId, now);
        return json(await ownerState(auth), 201, cors);
      }

      const ownerAccountMatch = path.match(/^\/api\/owner\/accounts\/([^/]+)$/);
      if (ownerAccountMatch && method === "PATCH") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const targetUserId = decodeURIComponent(ownerAccountMatch[1]);
        const body = await readJson(request);
        if (body.isMain !== undefined || body.role !== undefined) {
          return json({ error: "Role Main Owner tidak dapat diubah." }, 400, cors);
        }
        const name = String(body.name ?? "").trim();
        const email = normalizeEmail(body.email);
        const username = normalizeUsername(body.username);
        if (!name) return json({ error: "Nama wajib diisi." }, 400, cors);
        if (!validEmail(email)) return json({ error: "Email tidak valid." }, 400, cors);
        if (body.username !== undefined && username && !validUsername(username)) {
          return json({ error: "Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip." }, 400, cors);
        }
        const target = await d1First(db,
          `SELECT tm.user_id, COALESCE(tm.is_main, 0) AS is_main, tm.status, tm.permissions FROM tenant_members tm WHERE tm.tenant_id=? AND tm.user_id=?`,
          tenantId, targetUserId);
        if (!target) return json({ error: "Akun tidak ditemukan." }, 404, cors);

        const nextPassword = body.newPassword !== undefined
          ? String(body.newPassword)
          : body.password !== undefined
            ? String(body.password)
            : "";
        if (nextPassword && nextPassword.length < 8) {
          return json({ error: "Kata sandi baru minimal 8 karakter." }, 400, cors);
        }

        const nextStatus = body.status === undefined ? target.status : String(body.status);
        if (nextStatus !== "active" && nextStatus !== "disabled") {
          return json({ error: "Status akun tidak valid." }, 400, cors);
        }
        if (nextStatus === "disabled" && (Number(target.is_main) === 1 || targetUserId === auth.user.id)) {
          return json({ error: "Main Owner tidak dapat dinonaktifkan." }, 400, cors);
        }

        const conflict = await d1First(db, "SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?", email, targetUserId);
        if (conflict) return json({ error: "Email sudah digunakan akun lain." }, 409, cors);
        if (body.username !== undefined && username) {
          const usernameConflict = await d1First(db, "SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?", username, targetUserId);
          if (usernameConflict) return json({ error: "Username sudah digunakan akun lain." }, 409, cors);
        }

        if (nextStatus === "active" && target.status !== "active") {
          let reactivated = { changes: 0 };
          try {
            reactivated = await d1Run(
              db,
              `UPDATE tenant_members
               SET status = 'active'
               WHERE tenant_id = ? AND user_id = ? AND status != 'active'
                 AND (
                   SELECT COUNT(*) FROM tenant_members tm_cnt
                   JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
                   WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
                 ) < 5`,
              tenantId, targetUserId, tenantId,
            );
          } catch (err) {
            // Trigger D1 melindungi batas 5 jika ada request bersamaan.
            if (/MAX_ACCOUNTS_REACHED/i.test(String(err?.message || err))) reactivated = { changes: 0 };
            else throw err;
          }
          if (!reactivated.changes) {
            return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif)." }, 409, cors);
          }
        } else if (nextStatus === "disabled" && target.status === "active") {
          await d1Run(db, "UPDATE tenant_members SET status = 'disabled' WHERE tenant_id = ? AND user_id = ?", tenantId, targetUserId);
          await d1Run(db, "UPDATE owner_sessions SET revoked_at = ? WHERE tenant_id = ? AND user_id = ? AND revoked_at IS NULL", Date.now(), tenantId, targetUserId);
        }

        if (body.permissions !== undefined && Number(target.is_main) !== 1) {
          const permissions = sanitizePermissions(body.permissions);
          await d1Run(
            db,
            "UPDATE tenant_members SET permissions = ? WHERE tenant_id = ? AND user_id = ?",
            JSON.stringify(permissions),
            tenantId,
            targetUserId,
          );
        }

        if (nextPassword) {
          const nextHash = await hashPassword(nextPassword);
          await d1Run(
            db,
            "UPDATE users SET name=?, email=?, username = CASE WHEN ? = 1 THEN NULLIF(?, '') ELSE username END, password_hash=? WHERE id=?",
            name,
            email,
            body.username !== undefined ? 1 : 0,
            username,
            nextHash,
            targetUserId,
          );
          // Reset kata sandi mencabut sesi lama akun tersebut agar kredensial
          // lama tidak lagi berlaku. Sesi Main Owner yang sedang dipakai tetap aktif.
          await d1Run(
            db,
            "UPDATE owner_sessions SET revoked_at = ? WHERE tenant_id = ? AND user_id = ? AND revoked_at IS NULL AND id != ?",
            Date.now(),
            tenantId,
            targetUserId,
            auth.claims.jti,
          );
        } else {
          await d1Run(
            db,
            "UPDATE users SET name=?, email=?, username = CASE WHEN ? = 1 THEN NULLIF(?, '') ELSE username END WHERE id=?",
            name,
            email,
            body.username !== undefined ? 1 : 0,
            username,
            targetUserId,
          );
        }
        await d1Run(db, `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at) VALUES (?, ?, ?, 'owner.updated', ?, ?)`,
          newId("log-"), tenantId, auth.user.id, targetUserId, Date.now());
        return json(await ownerState(auth), 200, cors);
      }

      if (ownerAccountMatch && method === "DELETE") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const targetUserId = decodeURIComponent(ownerAccountMatch[1]);
        if (targetUserId === auth.user.id) {
          return json({ error: "Main Owner yang sedang login tidak bisa dihapus." }, 400, cors);
        }
        const target = await d1First(
          db,
          "SELECT user_id, COALESCE(is_main, 0) AS is_main, status FROM tenant_members WHERE tenant_id = ? AND user_id = ?",
          tenantId,
          targetUserId,
        );
        if (!target) return json({ error: "Akun Owner tidak ditemukan." }, 404, cors);
        if (Number(target.is_main) === 1) {
          return json({ error: "Main Owner tidak dapat dihapus." }, 400, cors);
        }
        const count = await ownerCount();
        if (target.status === "active" && count <= 1) {
          return json({ error: "Owner terakhir tidak bisa dihapus." }, 400, cors);
        }

        await d1Run(db, "UPDATE owner_sessions SET revoked_at = ? WHERE tenant_id = ? AND user_id = ? AND revoked_at IS NULL", Date.now(), tenantId, targetUserId);
        await d1Run(db, "DELETE FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND COALESCE(is_main, 0) = 0", tenantId, targetUserId);
        await d1Run(db, "DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE user_id = ?)", targetUserId, targetUserId);
        await d1Run(db, `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at) VALUES (?, ?, ?, 'owner.deleted', ?, ?)`,
          newId("log-"), tenantId, auth.user.id, targetUserId, Date.now());
        return json(await ownerState(auth), 200, cors);
      }

      // 3d. Permintaan pendaftaran publik: hanya Main Owner yang boleh melihat,
      // menyetujui, atau menolak. Akun dibuat hanya saat persetujuan.
      if (path === "/api/owner/registration-requests" && method === "GET") {
        const { error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const rows = await d1All(
          db,
          `SELECT id, name, email, username, requested_permissions, status, review_note,
                  reviewed_at, created_at, updated_at
           FROM owner_registration_requests WHERE tenant_id = ?
           ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 100`,
          tenantId,
        );
        return json({
          requests: rows.map((row) => ({
            id: row.id,
            name: row.name,
            email: row.email,
            username: row.username,
            permissions: parsePermissions(row.requested_permissions),
            status: row.status,
            reviewNote: row.review_note || "",
            reviewedAt: row.reviewed_at ?? null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })),
          pendingCount: rows.filter((row) => row.status === "pending").length,
          activeCount: await ownerCount(),
          maxOwners: 5,
        }, 200, cors);
      }

      const registrationReviewMatch = path.match(/^\/api\/owner\/registration-requests\/([^/]+)\/(approve|reject)$/);
      if (registrationReviewMatch && method === "POST") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const requestId = decodeURIComponent(registrationReviewMatch[1]);
        const action = registrationReviewMatch[2];
        const target = await d1First(
          db,
          "SELECT * FROM owner_registration_requests WHERE tenant_id = ? AND id = ?",
          tenantId,
          requestId,
        );
        if (!target) return json({ error: "Permintaan pendaftaran tidak ditemukan." }, 404, cors);
        if (target.status !== "pending") {
          return json({ error: "Permintaan ini sudah disetujui atau ditolak." }, 409, cors);
        }
        const body = await readJson(request);
        const now = Date.now();

        if (action === "reject") {
          const note = String(body.note ?? "").trim().slice(0, 300);
          const updated = await d1Run(
            db,
            `UPDATE owner_registration_requests
             SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = ?, updated_at = ?
             WHERE id = ? AND tenant_id = ? AND status = 'pending'`,
            auth.user.id, now, note, now, requestId, tenantId,
          );
          if (!updated.changes) return json({ error: "Permintaan sudah diproses." }, 409, cors);
          await d1Run(
            db,
            `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
             VALUES (?, ?, ?, 'owner.registration_rejected', ?, ?)`,
            newId("log-"), tenantId, auth.user.id, requestId, now,
          );
          return json({ ok: true, status: "rejected" }, 200, cors);
        }

        if ((await ownerCount()) >= 5) {
          return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif). Nonaktifkan akun lain terlebih dahulu." }, 409, cors);
        }
        const permissions = sanitizePermissions(body.permissions);
        const conflict = await d1First(
          db,
          "SELECT id FROM users WHERE email = ? OR username = ?",
          target.email,
          target.username,
        );
        if (conflict) {
          return json({ error: "Email atau username sudah digunakan akun lain. Tolak permintaan ini atau minta data lain." }, 409, cors);
        }

        // Batch bersifat atomik di D1: trigger batas 5 dan unique index email
        // memblokir persetujuan bersamaan yang melebihi kuota / menduplikat akun.
        const userId = newId("usr-");
        try {
          await d1Batch(db, [
            { sql: `INSERT INTO users (id, email, username, password_hash, name, status, created_at)
                    VALUES (?, ?, ?, ?, ?, 'active', ?)`,
              params: [userId, target.email, target.username, target.password_hash, target.name, now] },
            { sql: `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main, permissions)
                    VALUES (?, ?, 'staff', 'active', ?, 0, ?)`,
              params: [tenantId, userId, now, JSON.stringify(permissions)] },
            { sql: `UPDATE owner_registration_requests
                    SET status = 'approved', reviewed_by = ?, reviewed_at = ?, updated_at = ?
                    WHERE id = ? AND tenant_id = ? AND status = 'pending'`,
              params: [auth.user.id, now, now, requestId, tenantId] },
            { sql: `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
                    VALUES (?, ?, ?, 'owner.registration_approved', ?, ?)`,
              params: [newId("log-"), tenantId, auth.user.id, userId, now] },
          ]);
        } catch (err) {
          const message = String(err?.message || err);
          if (/MAX_ACCOUNTS_REACHED/i.test(message)) {
            return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif). Nonaktifkan akun lain terlebih dahulu." }, 409, cors);
          }
          if (/UNIQUE/i.test(message)) {
            const latest = await d1First(
              db,
              "SELECT status FROM owner_registration_requests WHERE tenant_id = ? AND id = ?",
              tenantId, requestId,
            );
            if (latest?.status !== "pending") return json({ error: "Permintaan ini sudah diproses." }, 409, cors);
            return json({ error: "Email atau username sudah digunakan akun lain." }, 409, cors);
          }
          throw err;
        }
        return json({
          ok: true,
          status: "approved",
          account: {
            id: userId,
            email: target.email,
            username: target.username,
            name: target.name,
            permissions,
          },
          state: await ownerState(auth),
        }, 200, cors);
      }

      if (path === "/api/owner/change-password" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const currentPassword = String(body.currentPassword ?? "");
        const newPassword = String(body.newPassword ?? "");
        if (!currentPassword || !newPassword) {
          return json({ error: "Password lama dan password baru wajib diisi." }, 400, cors);
        }
        if (newPassword.length < 8) {
          return json({ error: "Kata sandi baru minimal 8 karakter." }, 400, cors);
        }
        const user = await d1First(db, "SELECT * FROM users WHERE id = ?", auth.user.id);
        if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
          return json({ error: "Password lama tidak sesuai." }, 401, cors);
        }
        const nextHash = await hashPassword(newPassword);
        await d1Run(db, "UPDATE users SET password_hash = ? WHERE id = ?", nextHash, auth.user.id);
        await d1Run(
          db,
          "UPDATE owner_sessions SET revoked_at = ? WHERE tenant_id = ? AND user_id = ? AND revoked_at IS NULL AND id != ?",
          Date.now(),
          tenantId,
          auth.user.id,
          auth.claims.jti,
        );
        await d1Run(
          db,
          `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
           VALUES (?, ?, ?, 'owner.password_changed', ?, ?)`,
          newId("log-"),
          tenantId,
          auth.user.id,
          auth.user.id,
          Date.now(),
        );
        return json({ ok: true, message: "Kata sandi berhasil diubah." }, 200, cors);
      }

      // 3c. Undangan akun Staff. Hanya Main Owner yang dapat membuat undangan;
      // pendaftaran mandiri tetap tertutup tanpa kode undangan yang valid.
      if (path === "/api/owner/invites" && method === "GET") {
        const { error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const rows = await d1All(
          db,
          `SELECT id, permissions, expires_at, used_at, used_by, revoked_at, created_at
           FROM owner_invites WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`,
          tenantId,
        );
        return json({
          invites: rows.map((row) => ({
            id: row.id,
            permissions: parsePermissions(row.permissions),
            expiresAt: row.expires_at,
            usedAt: row.used_at,
            revokedAt: row.revoked_at,
            createdAt: row.created_at,
            status: row.revoked_at
              ? "revoked"
              : row.used_at
                ? "used"
                : Number(row.expires_at) <= Date.now()
                  ? "expired"
                  : "active",
          })),
          maxOwners: 5,
          activeCount: await ownerCount(),
        }, 200, cors);
      }

      if (path === "/api/owner/invites" && method === "POST") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        if ((await ownerCount()) >= 5) {
          return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif)." }, 409, cors);
        }
        const body = await readJson(request);
        const permissions = sanitizePermissions(body.permissions);
        const requestedHours = Number(body.expiresInHours);
        const hours = Number.isFinite(requestedHours)
          ? Math.min(168, Math.max(1, Math.round(requestedHours)))
          : 72;
        const code = randomCode(24);
        const codeHash = await sha256Hex(code);
        const now = Date.now();
        const id = newId("inv-");
        const expiresAt = now + hours * 60 * 60 * 1000;
        await d1Run(
          db,
          `INSERT INTO owner_invites (id, tenant_id, code_hash, created_by, permissions, expires_at, used_at, used_by, revoked_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)`,
          id, tenantId, codeHash, auth.user.id, JSON.stringify(permissions), expiresAt, now,
        );
        await d1Run(
          db,
          `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
           VALUES (?, ?, ?, 'owner.invite_created', ?, ?)`,
          newId("log-"), tenantId, auth.user.id, id, now,
        );
        return json({
          invite: { id, code, permissions, expiresAt, createdAt: now },
          message: "Tautan undangan berhasil dibuat. Kode hanya ditampilkan sekali.",
        }, 201, cors);
      }

      const ownerInviteMatch = path.match(/^\/api\/owner\/invites\/([^/]+)$/);
      if (ownerInviteMatch && method === "DELETE") {
        const { auth, error } = await requireMainOwner(request, env, tenantId);
        if (error) return error;
        const inviteId = decodeURIComponent(ownerInviteMatch[1]);
        const result = await d1Run(
          db,
          `UPDATE owner_invites SET revoked_at = ?
           WHERE id = ? AND tenant_id = ? AND used_at IS NULL AND revoked_at IS NULL`,
          Date.now(), inviteId, tenantId,
        );
        if (!result.changes) {
          return json({ error: "Undangan tidak ditemukan atau sudah digunakan." }, 404, cors);
        }
        await d1Run(
          db,
          `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
           VALUES (?, ?, ?, 'owner.invite_revoked', ?, ?)`,
          newId("log-"), tenantId, auth.user.id, inviteId, Date.now(),
        );
        return json({ ok: true }, 200, cors);
      }

      if (path === "/api/owner/invite-info" && method === "GET") {
        const code = String(url.searchParams.get("code") || "").trim();
        if (!code) return json({ valid: false, error: "Kode undangan wajib diisi." }, 400, cors);
        const invite = await d1First(
          db,
          "SELECT * FROM owner_invites WHERE tenant_id = ? AND code_hash = ?",
          tenantId,
          await sha256Hex(code),
        );
        const count = await ownerCount();
        const tenant = await d1First(db, "SELECT name FROM tenants WHERE id = ?", tenantId);
        let reason = "";
        if (!invite) reason = "Kode undangan tidak ditemukan.";
        else if (invite.revoked_at) reason = "Undangan sudah dibatalkan.";
        else if (invite.used_at) reason = "Undangan sudah pernah digunakan.";
        else if (Number(invite.expires_at) <= Date.now()) reason = "Undangan sudah kedaluwarsa.";
        else if (count >= 5) reason = "Kapasitas akun sudah penuh.";
        return json({
          valid: !reason,
          reason,
          tenantName: tenant?.name || "Sampaharu",
          role: "staff",
          permissions: parsePermissions(invite?.permissions),
          expiresAt: invite?.expires_at ?? null,
          activeCount: count,
          maxOwners: 5,
          slotsLeft: Math.max(0, 5 - count),
        }, 200, cors);
      }

      if (path === "/api/owner/register-invite" && method === "POST") {
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        const body = await readJson(request);
        const code = String(body.code ?? "").trim();
        const email = normalizeEmail(body.email);
        const username = normalizeUsername(body.username);
        const password = String(body.password ?? "");
        const name = String(body.name ?? "").trim();
        if (!code) return json({ error: "Kode undangan wajib diisi." }, 400, cors);
        if (!name) return json({ error: "Nama lengkap wajib diisi." }, 400, cors);
        if (!validEmail(email)) return json({ error: "Format email tidak valid." }, 400, cors);
        if (!username) return json({ error: "Username wajib diisi." }, 400, cors);
        if (!validUsername(username)) {
          return json({ error: "Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip." }, 400, cors);
        }
        if (password.length < 8) return json({ error: "Kata sandi minimal 8 karakter." }, 400, cors);

        const invite = await d1First(
          db,
          "SELECT * FROM owner_invites WHERE tenant_id = ? AND code_hash = ?",
          tenantId,
          await sha256Hex(code),
        );
        if (!invite || invite.revoked_at || invite.used_at || Number(invite.expires_at) <= Date.now()) {
          return json({ error: "Undangan tidak valid atau sudah kedaluwarsa. Hubungi Main Owner." }, 410, cors);
        }
        if ((await ownerCount()) >= 5) {
          return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif)." }, 409, cors);
        }
        const existing = await d1First(
          db,
          "SELECT id FROM users WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE",
          email,
          username,
        );
        if (existing) return json({ error: "Email atau username sudah terdaftar." }, 409, cors);

        const userId = newId("usr-");
        const now = Date.now();
        const passwordHash = await hashPassword(password);
        try {
          await d1Run(
            db,
            `INSERT INTO users (id, email, username, password_hash, name, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'active', ?)`,
            userId, email, username, passwordHash, name, now,
          );
        } catch (err) {
          if (/UNIQUE/i.test(String(err?.message || err))) {
            return json({ error: "Email atau username sudah terdaftar." }, 409, cors);
          }
          throw err;
        }

        const permissions = parsePermissions(invite.permissions);
        let inserted;
        try {
          inserted = await d1Run(
            db,
            `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main, permissions)
             SELECT ?, ?, 'staff', 'active', ?, 0, ?
             WHERE (
               SELECT COUNT(*) FROM tenant_members tm_cnt
               JOIN users u_cnt ON u_cnt.id = tm_cnt.user_id
               WHERE tm_cnt.tenant_id = ? AND tm_cnt.status = 'active' AND u_cnt.status = 'active'
             ) < 5`,
            tenantId, userId, now, JSON.stringify(permissions), tenantId,
          );
        } catch (err) {
          if (/MAX_ACCOUNTS_REACHED/i.test(String(err?.message || err))) inserted = { changes: 0 };
          else throw err;
        }
        if (!inserted?.changes) {
          await d1Run(db, "DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE user_id = ?)", userId, userId);
          return json({ error: "Kapasitas akun sudah penuh (maksimal 5 akun aktif)." }, 409, cors);
        }

        const claimed = await d1Run(
          db,
          `UPDATE owner_invites SET used_at = ?, used_by = ?
           WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
          now, userId, invite.id, now,
        );
        if (!claimed.changes) {
          await d1Run(db, "DELETE FROM tenant_members WHERE tenant_id = ? AND user_id = ?", tenantId, userId);
          await d1Run(db, "DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM tenant_members WHERE user_id = ?)", userId, userId);
          return json({ error: "Undangan sudah digunakan. Hubungi Main Owner." }, 410, cors);
        }

        await d1Run(
          db,
          `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
           VALUES (?, ?, ?, 'owner.registered_invite', ?, ?)`,
          newId("log-"), tenantId, userId, userId, now,
        );
        const token = await createSessionToken({ id: userId, email }, { role: "staff" }, secret);
        return json({
          token,
          demo: false,
          id: userId,
          email,
          username,
          name,
          role: "staff",
          isMain: false,
          permissions,
        }, 201, cors);
      }

      // 4 & 5. Bootstrap
      if (path === "/api/bootstrap" && method === "GET") {
        return json(await buildBootstrap(env, context), 200, cors);
      }
      if (path === "/api/owner/bootstrap" && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        return json(
          await buildBootstrap(env, context, {
            includeOwnerData: true,
            permissions: auth.permissions,
          }),
          200,
          cors,
        );
      }

      // Upload aset R2 untuk tenant aktif.
      if (path === "/api/assets" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        if (!env.ASSETS) return r2UnavailableError(cors);
        const body = await readJson(request);
        const scopedKey = await putR2Asset(
          env,
          tenantId,
          body.key,
          body.base64,
          body.contentType,
        );
        if (!scopedKey) {
          return json({ error: "Kunci, ukuran, atau isi aset tidak valid." }, 400, cors);
        }
        return json({ url: assetUrl(tenantId, scopedKey), key: scopedKey }, 201, cors);
      }

      // 6. Update produk
      let match = path.match(/^\/api\/products\/([^/]+)$/);
      if (match && method === "PUT") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = decodeURIComponent(match[1]);
        const body = await readJson(request);
        const existing = await d1First(
          db,
          "SELECT * FROM products WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Produk tidak ditemukan." }, 404, cors);

        const next = {
          name: String(body.name ?? existing.name).trim(),
          tag: String(body.tag ?? existing.tag),
          description: String(body.description ?? existing.description),
          price: Number(body.price ?? existing.price),
          category: String(body.category ?? existing.category),
          available:
            body.available === undefined
              ? existing.available
              : body.available === false || body.available === 0
                ? 0
                : 1,
          image: String(body.image ?? existing.image),
        };
        if (!next.name || !Number.isFinite(next.price) || next.price <= 0) {
          return json({ error: "Nama dan harga produk wajib valid." }, 400, cors);
        }
        await d1Run(
          db,
          `UPDATE products SET name = ?, tag = ?, description = ?, price = ?, category = ?,
            available = ?, image = ? WHERE tenant_id = ? AND id = ?`,
          next.name,
          next.tag,
          next.description,
          next.price,
          next.category,
          next.available,
          next.image,
          tenantId,
          id,
        );
        const row = await d1First(
          db,
          "SELECT * FROM products WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ product: toProduct(row, tenantId) }, 200, cors);
      }

      // 8. Hapus produk + resepnya
      if (match && method === "DELETE") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = decodeURIComponent(match[1]);
        const existing = await d1First(
          db,
          "SELECT id FROM products WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Produk tidak ditemukan." }, 404, cors);
        await d1Batch(db, [
          {
            sql: "DELETE FROM recipes WHERE tenant_id = ? AND product_id = ?",
            params: [tenantId, id],
          },
          {
            sql: "DELETE FROM products WHERE tenant_id = ? AND id = ?",
            params: [tenantId, id],
          },
        ]);
        return json({ ok: true }, 200, cors);
      }

      // 7. Tambah produk
      if (path === "/api/products" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const price = Number(body.price);
        if (!String(body.name ?? "").trim() || !Number.isFinite(price) || price <= 0) {
          return json({ error: "Nama dan harga produk wajib valid." }, 400, cors);
        }
        const slug = String(body.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") || "produk";
        const id = `${slug}-${Date.now().toString(36)}`;
        await d1Run(
          db,
          `INSERT INTO products
            (tenant_id, id, name, tag, description, price, category, available, visual, image)
           VALUES (?, ?, ?, '', '', ?, 'Signature Coffee', 1, '☕', ?)`,
          tenantId,
          id,
          String(body.name).trim(),
          price,
          String(body.image ?? ""),
        );
        const row = await d1First(
          db,
          "SELECT * FROM products WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ product: toProduct(row, tenantId) }, 201, cors);
      }

      // 9. Opname stok + riwayat
      match = path.match(/^\/api\/ingredients\/([^/]+)$/);
      if (match && method === "PUT") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = decodeURIComponent(match[1]);
        const body = await readJson(request);
        const existing = await d1First(
          db,
          "SELECT * FROM ingredients WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Bahan tidak ditemukan." }, 404, cors);
        let stock;
        if (body.delta !== undefined) {
          const delta = Number(body.delta);
          if (!Number.isFinite(delta) || delta === 0) return json({ error: "Delta stok tidak valid." }, 400, cors);
          stock = Math.max(0, Number(existing.stock) + delta);
        } else {
          stock = Number(body.stock);
          if (!Number.isFinite(stock) || stock < 0) return json({ error: "Stok harus berupa angka non-negatif." }, 400, cors);
        }
        const delta = stock - existing.stock;
        const statements = [
          {
            sql: "UPDATE ingredients SET stock = ? WHERE tenant_id = ? AND id = ?",
            params: [stock, tenantId, id],
          },
        ];
        if (delta !== 0) {
          statements.push({
            sql: `INSERT INTO stock_movements
              (tenant_id, id, time, ingredient_id, change_amount, source, note)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
            params: [
              tenantId,
              `SM-OPNAME-${Date.now()}`,
              "Baru saja",
              id,
              delta,
              "Opname",
              "Penyesuaian manual dari halaman stok",
            ],
          });
        }
        await d1Batch(db, statements);
        const row = await d1First(
          db,
          "SELECT * FROM ingredients WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ ingredient: toIngredient(row) }, 200, cors);
      }

      // 10. Resep produk
      match = path.match(/^\/api\/recipes\/([^/]+)$/);
      if (match && method === "PUT") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const productId = decodeURIComponent(match[1]);
        const body = await readJson(request);
        const items = body.items;
        if (!Array.isArray(items)) {
          return json({ error: "Format bahan tidak valid." }, 400, cors);
        }
        const product = await d1First(
          db,
          "SELECT id FROM products WHERE tenant_id = ? AND id = ?",
          tenantId,
          productId,
        );
        if (!product) return json({ error: "Produk tidak ditemukan." }, 404, cors);

        const unique = new Map();
        for (const item of items) {
          const ingredientId = String(item.ingredientId ?? "");
          if (!ingredientId) continue;
          unique.set(ingredientId, {
            ingredientId,
            amount: Number(item.amount) || 0,
            unit: String(item.unit ?? ""),
          });
        }
        for (const item of unique.values()) {
          const ingredient = await d1First(
            db,
            "SELECT id FROM ingredients WHERE tenant_id = ? AND id = ?",
            tenantId,
            item.ingredientId,
          );
          if (!ingredient) {
            return json({ error: `Bahan tidak ditemukan: ${item.ingredientId}` }, 400, cors);
          }
        }

        const statements = [
          {
            sql: "DELETE FROM recipes WHERE tenant_id = ? AND product_id = ?",
            params: [tenantId, productId],
          },
        ];
        for (const item of unique.values()) {
          statements.push({
            sql: `INSERT INTO recipes (tenant_id, product_id, ingredient_id, amount, unit)
                  VALUES (?, ?, ?, ?, ?)`,
            params: [tenantId, productId, item.ingredientId, item.amount, item.unit],
          });
        }
        await d1Batch(db, statements);
        return json({ ok: true }, 200, cors);
      }

      // 11. Buat pesanan customer
      if (path === "/api/orders" && method === "POST") {
        const body = await readJson(request);
        if (!String(body.customer ?? "").trim() || !String(body.phone ?? "").trim()) {
          return json({ error: "Nama dan nomor WhatsApp wajib diisi." }, 400, cors);
        }
        if (!Array.isArray(body.items) || body.items.length === 0) {
          return json({ error: "Keranjang masih kosong." }, 400, cors);
        }
        const custAuth = await requireCustomer(request);
        const customerId = custAuth?.customer?.id || "";

        const enriched = [];
        for (const line of body.items) {
          const product = await d1First(db, "SELECT * FROM products WHERE tenant_id = ? AND id = ?", tenantId, line.productId);
          if (!product || !product.available) return json({ error: `Produk tidak tersedia: ${line.productId}` }, 400, cors);
          const qty = Number(line.qty);
          if (!Number.isInteger(qty) || qty < 1) return json({ error: "Jumlah produk tidak valid." }, 400, cors);
          enriched.push({ productId: product.id, name: product.name, qty, options: String(line.options ?? "Standar"), price: Number(product.price), subtotal: Number(product.price) * qty });
        }

        const id = await nextOrderId(env, tenantId);
        const total = enriched.reduce((sum, line) => sum + line.subtotal, 0);
        const paymentLabel = String(body.payment || "QRIS");
        const channel = String(body.source || "Customer Web").trim() || "Customer Web";
        const pickupLabel = String(body.pickup || "").trim();
        const customerNote = String(body.note || "").trim();
        const keterangan = [
          customerNote ? `Catatan: ${customerNote}` : "Tidak ada catatan khusus dari customer.",
          pickupLabel ? `Pengambilan: ${pickupLabel}` : "",
          `Sumber: ${channel}`,
        ].filter(Boolean).join(" • ");
        const reference = paymentLabel.toLowerCase().includes("tunai")
          ? `TUNAI-${Date.now()}`
          : `DUMMY-${paymentLabel.replace(/\s+/g, "").toUpperCase()}-${Date.now()}`;
        const now = Date.now();
        const order = { id: `#${id}`, customer: String(body.customer).trim(), phone: String(body.phone).trim(), payment: paymentLabel,
          items: enriched, total, status: "Menunggu Pembayaran", paymentStatus: "Menunggu", note: keterangan, channel, createdAtMs: now, paymentReference: reference };
        order.whatsappLink = buildWhatsappLink(order, context.settings);

        const statements = [
          { sql: `INSERT INTO orders
            (tenant_id, id, date, customer, phone, channel, items_label, items_json,
             payment, total, payment_status, order_status, payment_reference,
             whatsapp_link, note, created_at, updated_at, customer_id, payment_provider, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dummy', ?)`,
            params: [tenantId, id, "Baru saja", order.customer, order.phone, channel,
              enriched.map((line) => `${line.qty}x ${line.name}`).join(", "), JSON.stringify(enriched),
              order.payment, order.total, order.paymentStatus, order.status, reference,
              order.whatsappLink, keterangan, now, now, customerId, total] },
          { sql: `INSERT INTO order_status_history (tenant_id,id,order_id,from_status,to_status,actor_type,actor_id,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
            params: [tenantId, newId("osh-"), id, "", "Menunggu Pembayaran", "customer", customerId || "guest", "Pesanan dibuat", now] },
        ];
        for (const line of enriched) {
          statements.push({ sql: `INSERT INTO order_items (tenant_id,id,order_id,product_id,qty,options,subtotal,created_at,product_name,unit_price,line_total)
             VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant_id,id) DO NOTHING`,
            params: [tenantId, newId("oi-"), id, line.productId, line.qty, line.options, line.subtotal, now, line.name, line.price, line.subtotal] });
        }
        await d1Batch(db, statements);
        const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
        return json({ order: toOrder(row, tenantId) }, 201, cors);
      }

      // 12. Konfirmasi pembayaran (dummy gateway) + snapshot HPP + potong stok atomik/idempotent
      match = path.match(/^\/api\/orders\/([^/]+)\/pay$/);
      if (match && method === "POST") {
        const id = rawId(decodeURIComponent(match[1]));
        const existing = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);

        const items = parseItems(existing);
        const wasPaid = existing.payment_status === "Lunas";
        const now = Date.now();

        let hppTotal = existing.hpp_total;
        let grossProfit = existing.gross_profit;
        let revenueTotal = existing.revenue_total;
        const needsSnapshot = (hppTotal === null || hppTotal === undefined) && !existing.inventory_applied_at;
        let perLine = [];
        if (needsSnapshot) {
          try {
            const hpp = await computeHppForItems(items);
            perLine = hpp.perLine;
            hppTotal = hpp.hppTotal; // null if recipe/cost missing -> do NOT fake
            revenueTotal = Number(existing.total || 0);
            grossProfit = (hppTotal == null) ? null : (revenueTotal - hppTotal);
          } catch (e) {
            // Missing cost columns / incomplete schema: do not fake HPP.
            hppTotal = null; grossProfit = null; revenueTotal = Number(existing.total || 0);
          }
        } else {
          revenueTotal = existing.revenue_total ?? Number(existing.total || 0);
          grossProfit = existing.gross_profit ?? ((hppTotal == null) ? null : (revenueTotal - Number(hppTotal)));
        }

        if (wasPaid) {
          await applyInventoryDeduction(id, items, "Baru saja");
          const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
          return json({ order: toOrder(row, tenantId), duplicate: true, message: "Pembayaran sudah dikonfirmasi sebelumnya." }, 200, cors);
        }

        await d1Run(db, `UPDATE orders SET payment_status='Lunas', order_status=CASE WHEN order_status='Menunggu Pembayaran' THEN 'Disiapkan Barista' ELSE order_status END,
              paid_at=COALESCE(paid_at,?), updated_at=?, hpp_total=?, revenue_total=?, gross_profit=?, payment_provider=COALESCE(NULLIF(payment_provider,''),'dummy')
              WHERE tenant_id=? AND id=?`,
            now, now, hppTotal, revenueTotal, grossProfit, tenantId, id);
        await d1Try(db, `INSERT INTO payments (tenant_id,id,order_id,method,amount,status,reference,created_at,provider,raw_status,verified_at,idempotency_key)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            tenantId, `PAY-${id}`, id, existing.payment, Number(existing.total||0), 'Lunas', existing.payment_reference, now, 'dummy', 'PAID', now, `dummy:${tenantId}:${id}`);

        for (const p of perLine) {
          if (p.hppTotal == null && !p.hasRecipe) continue;
          await d1Try(db, `UPDATE order_items SET hpp_unit=?, hpp_total=?, recipe_snapshot_json=? WHERE tenant_id=? AND order_id=? AND product_id=?`,
            p.hppUnit, p.hppTotal, JSON.stringify(p.recipeSnapshot || []), tenantId, id, p.productId);
        }

        await applyInventoryDeduction(id, items, "Baru saja");
        await logOrderStatus(id, existing.order_status || 'Menunggu Pembayaran', 'Disiapkan Barista', 'system', 'payment', 'Pembayaran dikonfirmasi (dummy) & stok dipotong otomatis');

        const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
        const hppNote = (hppTotal == null) ? " HPP belum bisa dihitung penuh karena sebagian resep/biaya bahan belum lengkap (tidak dikarang)." : "";
        return json({ order: toOrder(row, tenantId), message: `Pembayaran dikonfirmasi. Stok dipotong otomatis sesuai resep.${hppNote}` }, 200, cors);
      }

      // 13. Status pesanan untuk customer
      match = path.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (match && method === "GET") {
        const id = rawId(decodeURIComponent(match[1]));
        const row = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!row) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);
        return json({ order: toOrder(row, tenantId) }, 200, cors);
      }

      // 14. Update status oleh owner
      if (match && method === "PATCH") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const status = String(body.status ?? "");
        if (!ORDER_STATUSES.includes(status)) return json({ error: "Status pesanan tidak valid." }, 400, cors);
        const existing = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);
        if (existing.order_status === status) {
          return json({ order: toOrder(existing, tenantId), message: "Status pesanan sudah sama." }, 200, cors);
        }

        const now = Date.now();
        const items = parseItems(existing);
        // If cancelling a paid/deducted order, restock once (idempotent)
        if (status === "Batal" && existing.inventory_applied_at) {
          await restockInventoryForCancellation(id, items, "Baru saja");
          await d1Try(db, "UPDATE orders SET cancelled_at=? WHERE tenant_id=? AND id=? AND cancelled_at IS NULL", now, tenantId, id);
        }

        const ownerUpdate = `Owner mengubah status pesanan menjadi ${status}`;
        await d1Run(db, `UPDATE orders SET order_status = ?, updated_at = ?, owner_update = ? WHERE tenant_id = ? AND id = ?`,
          status, now, ownerUpdate, tenantId, id);
        await logOrderStatus(id, existing.order_status, status, 'owner', auth.user.id, ownerUpdate);

        const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id = ? AND id = ?", tenantId, id);
        return json({ order: toOrder(row, tenantId), message: ownerUpdate }, 200, cors);
      }

      // 15. Edit detail transaksi oleh owner
      match = path.match(/^\/api\/orders\/([^/]+)$/);
      if (match && method === "PATCH") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const existing = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);

        const next = {
          customer: String(body.customer ?? existing.customer).trim(),
          phone: String(body.phone ?? existing.phone).trim(),
          payment: String(body.payment ?? existing.payment).trim(),
          paymentStatus: String(body.paymentStatus ?? existing.payment_status),
          orderStatus: String(body.orderStatus ?? existing.order_status),
          note: String(body.note ?? existing.note ?? "").trim(),
        };
        if (!next.customer || !next.phone) {
          return json({ error: "Nama dan nomor WhatsApp wajib diisi." }, 400, cors);
        }
        if (!next.payment) {
          return json({ error: "Metode pembayaran wajib diisi." }, 400, cors);
        }
        if (!PAYMENT_STATUSES.includes(next.paymentStatus)) {
          return json({ error: "Status pembayaran tidak valid." }, 400, cors);
        }
        if (!ORDER_STATUSES.includes(next.orderStatus)) {
          return json({ error: "Status pesanan tidak valid." }, 400, cors);
        }

        const changes = [];
        if (next.customer !== existing.customer) changes.push(`Nama customer: ${next.customer}`);
        if (next.phone !== existing.phone) changes.push(`WhatsApp: ${next.phone}`);
        if (next.payment !== existing.payment) changes.push(`Pembayaran: ${next.payment}`);
        if (next.paymentStatus !== existing.payment_status) {
          changes.push(`Status bayar: ${next.paymentStatus}`);
        }
        if (next.orderStatus !== existing.order_status) {
          changes.push(`Status pesanan: ${next.orderStatus}`);
        }
        if (next.note !== (existing.note ?? "")) changes.push("Keterangan diperbarui");

        if (changes.length === 0) {
          return json({
            order: toOrder(existing, tenantId),
            changes: [],
            message: "Tidak ada perubahan data.",
          }, 200, cors);
        }

        const order = {
          ...toOrder(existing, tenantId),
          customer: next.customer,
          phone: next.phone,
          payment: next.payment,
          paymentStatus: next.paymentStatus,
          status: next.orderStatus,
          note: next.note,
        };
        order.whatsappLink = buildWhatsappLink(order, context.settings);
        const ownerUpdate = changes.join(" • ");
        await d1Run(
          db,
          `UPDATE orders SET customer = ?, phone = ?, payment = ?, payment_status = ?,
            order_status = ?, note = ?, whatsapp_link = ?, updated_at = ?, owner_update = ?
            WHERE tenant_id = ? AND id = ?`,
          next.customer,
          next.phone,
          next.payment,
          next.paymentStatus,
          next.orderStatus,
          next.note,
          order.whatsappLink,
          Date.now(),
          ownerUpdate,
          tenantId,
          id,
        );
        const row = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({
          order: toOrder(row, tenantId),
          changes,
          message: `Perubahan tersimpan dan notifikasi customer aktif: ${ownerUpdate}`,
        }, 200, cors);
      }

      // 16. PO diterima -> stok bertambah
      match = path.match(/^\/api\/purchase-orders\/([^/]+)$/);
      if (match && method === "PATCH") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const status = String(body.status ?? "");
        if (!["Draf", "Dikirim", "Diterima"].includes(status)) {
          return json({ error: "Status PO tidak valid." }, 400, cors);
        }
        const existing = await d1First(
          db,
          "SELECT * FROM purchase_orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "PO tidak ditemukan." }, 404, cors);

        const statements = [
          {
            sql: "UPDATE purchase_orders SET status = ? WHERE tenant_id = ? AND id = ?",
            params: [status, tenantId, id],
          },
        ];
        if (status === "Diterima" && !existing.stock_applied) {
          const detail = receivedStock[id];
          if (detail) {
            statements.push({
              sql: "UPDATE ingredients SET stock = stock + ? WHERE tenant_id = ? AND id = ?",
              params: [detail.amount, tenantId, detail.ingredientId],
            });
            statements.push({
              sql: `INSERT INTO stock_movements
                (tenant_id, id, time, ingredient_id, change_amount, source, note)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
              params: [
                tenantId,
                `SM-PO-${id}`,
                "Baru saja",
                detail.ingredientId,
                detail.amount,
                `#${id}`,
                `Stok diterima dari supplier (${detail.amount} ${detail.unit})`,
              ],
            });
          }
          statements.push({
            sql: "UPDATE purchase_orders SET stock_applied = 1 WHERE tenant_id = ? AND id = ?",
            params: [tenantId, id],
          });
        }
        await d1Batch(db, statements);
        const row = await d1First(
          db,
          "SELECT * FROM purchase_orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ purchaseOrder: toPurchaseOrder(row) }, 200, cors);
      }

      // 17. Pengiriman reseller baru
      if (path === "/api/reseller-shipments" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const reseller = String(body.reseller ?? "").trim();
        const item = String(body.item ?? "").trim();
        const amount = Number(body.amount);
        const unit = String(body.unit ?? "cup").trim() || "cup";
        const shippedAt = String(body.shippedAt ?? "").trim();
        const status = String(body.status ?? "Dikirim");
        if (!reseller || !item || !shippedAt) {
          return json({ error: "Reseller, barang, dan tanggal kirim wajib diisi." }, 400, cors);
        }
        if (!Number.isInteger(amount) || amount <= 0) {
          return json({ error: "Jumlah barang harus berupa angka positif." }, 400, cors);
        }
        if (!["Dikirim", "Diterima"].includes(status)) {
          return json({ error: "Status pengiriman tidak valid." }, 400, cors);
        }
        const id = await nextResellerShipmentId(env, tenantId);
        await d1Run(
          db,
          `INSERT INTO reseller_shipments
            (tenant_id, id, reseller, item, amount, unit, shipped_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          tenantId,
          id,
          reseller,
          item,
          amount,
          unit,
          shippedAt,
          status,
        );
        const row = await d1First(
          db,
          "SELECT * FROM reseller_shipments WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ shipment: toResellerShipment(row) }, 201, cors);
      }

      // 18. Status pengiriman reseller
      match = path.match(/^\/api\/reseller-shipments\/([^/]+)$/);
      if (match && method === "PATCH") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const status = String(body.status ?? "");
        if (!["Dikirim", "Diterima"].includes(status)) {
          return json({ error: "Status pengiriman tidak valid." }, 400, cors);
        }
        const result = await d1Run(
          db,
          "UPDATE reseller_shipments SET status = ? WHERE tenant_id = ? AND id = ?",
          status,
          tenantId,
          id,
        );
        if (!result.changes) {
          return json({ error: "Pengiriman tidak ditemukan." }, 404, cors);
        }
        const row = await d1First(
          db,
          "SELECT * FROM reseller_shipments WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ shipment: toResellerShipment(row) }, 200, cors);
      }

      // 19. Teks halaman
      if (path === "/api/page-contents" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const pageKey = String(body.pageKey ?? "").trim();
        const title = String(body.title ?? "").trim();
        const subtitle = String(body.subtitle ?? "").trim();
        const content = String(body.body ?? "").trim();
        if (!pageKey) {
          return json({ error: "Halaman tujuan wajib dipilih." }, 400, cors);
        }
        await d1Run(
          db,
          `INSERT INTO page_contents (tenant_id, page_key, title, subtitle, body)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(tenant_id, page_key) DO UPDATE SET
             title = excluded.title, subtitle = excluded.subtitle, body = excluded.body`,
          tenantId,
          pageKey,
          title,
          subtitle,
          content,
        );
        const row = await d1First(
          db,
          "SELECT * FROM page_contents WHERE tenant_id = ? AND page_key = ?",
          tenantId,
          pageKey,
        );
        return json({ pageContent: toPageContent(row) }, 200, cors);
      }

      // 20. Pengaturan fleksibel + override tenant_settings
      if (path === "/api/flex-settings" && method === "PUT") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const sections = body.sections;
        if (!Array.isArray(sections)) {
          return json({ error: "Format pengaturan tidak valid." }, 400, cors);
        }
        const existing = context.settingsRow ?? {};
        await d1Batch(db, [
          {
            sql: `INSERT INTO flex_settings (tenant_id, key, value) VALUES (?, 'sections', ?)
                  ON CONFLICT(tenant_id, key) DO UPDATE SET value = excluded.value`,
            params: [tenantId, JSON.stringify(sections)],
          },
          {
            sql: `UPDATE tenant_settings SET
                    brand_name = ?, opening_hours = ?, open_status = ?,
                    payment_mode = ?, updated_at = ? WHERE tenant_id = ?`,
            params: [
              sectionValue(sections, "Nama Brand") || existing.brand_name || "",
              sectionValue(sections, "Jam Operasional") || existing.opening_hours || "",
              sectionValue(sections, "Status Buka/Tutup") || existing.open_status || "Buka",
              sectionValue(sections, "Metode Aktif") || existing.payment_mode || "dummy",
              Date.now(),
              tenantId,
            ],
          },
        ]);
        return json({ ok: true, sections }, 200, cors);
      }

      // --- Manual QRIS / payment proof (tenant-scoped, R2 private for proofs) ---
      if (path === "/api/owner/payment-settings" && method === "PUT") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const body = await readJson(request);
        const merchantName = String(body.qrisMerchantName ?? "").trim().slice(0, 120);
        const instructions = String(body.qrisInstructions ?? "").trim().slice(0, 500);
        const enabled = body.qrisEnabled ? 1 : 0;
        let qrisImageKey = undefined;
        if (body.qrisImageBase64 && body.qrisImageContentType) {
          const ct = String(body.qrisImageContentType);
          if (!/^image\/(png|jpeg|jpg|webp)$/i.test(ct)) return json({ error: "Format QRIS harus PNG/JPG/WEBP." }, 400, cors);
          if (!env.ASSETS) return r2UnavailableError(cors);
          const key = `tenants/${tenantId}/qris/qris-${Date.now()}`;
          const stored = await putR2Asset(env, tenantId, key, body.qrisImageBase64, ct);
          if (!stored) return json({ error: "Gagal menyimpan gambar QRIS. Pastikan ukuran <= 5MB." }, 400, cors);
          qrisImageKey = stored;
        }
        if (body.removeQrisImage) qrisImageKey = "";
        const existing = await d1First(db, "SELECT * FROM tenant_settings WHERE tenant_id=?", tenantId);
        if (!existing) return json({ error: "Pengaturan tenant tidak ditemukan." }, 404, cors);
        await d1Run(db, `UPDATE tenant_settings SET qris_merchant_name=?, qris_instructions=?, qris_enabled=?, qris_image_key=COALESCE(?, qris_image_key), updated_at=? WHERE tenant_id=?`,
          merchantName, instructions, enabled, qrisImageKey === undefined ? null : qrisImageKey, Date.now(), tenantId);
        const s = await d1First(db, "SELECT * FROM tenant_settings WHERE tenant_id=?", tenantId);
        return json({ paymentSettings: {
          qrisEnabled: Boolean(s.qris_enabled),
          qrisMerchantName: s.qris_merchant_name || "",
          qrisInstructions: s.qris_instructions || "",
          qrisImageUrl: s.qris_image_key ? assetUrl(tenantId, s.qris_image_key) : "",
        }}, 200, cors);
      }

      // Customer uploads payment proof (manual QRIS). Allowed for order owner (customer session) or guest who knows order phone.
      match = path.match(/^\/api\/orders\/([^/]+)\/payment-proof$/);
      if (match && method === "POST") {
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const ct = String(body.contentType || "");
        const b64 = String(body.dataBase64 || "");
        if (!/^image\/(png|jpeg|jpg|webp)$/i.test(ct)) return json({ error: "Bukti transfer harus berupa gambar PNG/JPG/WEBP." }, 400, cors);
        if (!b64) return json({ error: "File bukti transfer wajib diunggah." }, 400, cors);
        const order = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
        if (!order) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);
        if (order.payment_status === "Lunas") return json({ error: "Pesanan ini sudah lunas." }, 400, cors);

        // authZ: customer session owns order OR guest provides matching phone
        const custAuth = await requireCustomer(request);
        const phone = String(body.phone || "").trim();
        const owns = custAuth && order.customer_id && custAuth.customer.id === order.customer_id;
        const phoneMatch = !order.customer_id && phone && normalizePhone(phone) === normalizePhone(order.phone);
        const guestMatch = order.customer_id ? false : phoneMatch;
        if (!owns && !guestMatch) return json({ error: "Anda tidak berhak mengunggah bukti untuk pesanan ini. Masuk ke akun yang sama atau gunakan nomor WhatsApp yang sesuai." }, 403, cors);
        if (!env.ASSETS) return r2UnavailableError(cors);

        const stored = await putPrivateR2Asset(env, tenantId, `payments/${id}/proof-${Date.now()}`, b64, ct);
        if (!stored) return json({ error: "Gagal menyimpan bukti transfer. Pastikan ukuran <= 5MB." }, 400, cors);
        const now = Date.now();
        await d1Run(db, `UPDATE orders SET payment_proof_key=?, payment_proof_uploaded_at=?, payment_proof_status='pending', payment_rejection_reason='', updated_at=?, owner_update=? WHERE tenant_id=? AND id=?`,
          stored, now, now, "Bukti transfer diunggah customer, menunggu verifikasi owner.", tenantId, id);
        await logOrderStatus(id, order.order_status, order.order_status, 'customer', custAuth?.customer?.id || 'guest', 'Bukti transfer diunggah (menunggu verifikasi owner)');
        const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
        return json({ order: toOrder(row, tenantId), message: "Bukti transfer berhasil diunggah. Menunggu verifikasi owner." }, 200, cors);
      }

      // Owner views payment proof (private)
      match = path.match(/^\/api\/owner\/orders\/([^/]+)\/payment-proof$/);
      if (match && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const order = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
        if (!order || !order.payment_proof_key) return json({ error: "Bukti transfer tidak ditemukan." }, 404, cors);
        if (!env.ASSETS) return r2UnavailableError(cors);
        const obj = await getPrivateR2Asset(env, tenantId, order.payment_proof_key);
        if (!obj) return json({ error: "File bukti transfer tidak ditemukan." }, 404, cors);
        return new Response(obj.body, { headers: { "Content-Type": obj.httpMetadata?.contentType || "application/octet-stream", "Cache-Control": "no-store", ...cors } });
      }

      // Owner verifies/rejects manual payment proof
      match = path.match(/^\/api\/owner\/orders\/([^/]+)\/verify-payment$/);
      if (match && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const action = String(body.action || "");
        const reason = String(body.reason || "").trim().slice(0, 300);
        const existing = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);

        if (action === "reject") {
          if (existing.payment_status === "Lunas") return json({ error: "Pesanan sudah lunas." }, 400, cors);
          const now = Date.now();
          await d1Run(db, `UPDATE orders SET payment_proof_status='rejected', payment_rejection_reason=?, payment_verified_by=?, payment_verified_at=?, updated_at=?, owner_update=? WHERE tenant_id=? AND id=?`,
            reason || "Bukti transfer ditolak. Silakan unggah ulang bukti yang jelas.", auth.user.id, now, now, "Bukti transfer ditolak owner. Customer perlu unggah ulang.", tenantId, id);
          await logOrderStatus(id, existing.order_status, existing.order_status, 'owner', auth.user.id, `Bukti pembayaran ditolak: ${reason || 'tanpa alasan'}`);
          const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
          return json({ order: toOrder(row, tenantId), message: "Bukti pembayaran ditolak. Customer dapat mengunggah ulang." }, 200, cors);
        }

        if (action !== "approve") return json({ error: "Aksi verifikasi tidak valid." }, 400, cors);

        // Approve = confirm paid (idempotent, same as pay)
        const items = parseItems(existing);
        const wasPaid = existing.payment_status === "Lunas";
        const now = Date.now();
        let hppTotal = existing.hpp_total; let grossProfit = existing.gross_profit; let revenueTotal = existing.revenue_total;
        const needsSnapshot = (hppTotal === null || hppTotal === undefined) && !existing.inventory_applied_at;
        let perLine = [];
        if (needsSnapshot) {
          try {
            const hpp = await computeHppForItems(items);
            perLine = hpp.perLine; hppTotal = hpp.hppTotal; revenueTotal = Number(existing.total || 0);
            grossProfit = (hppTotal == null) ? null : (revenueTotal - hppTotal);
          } catch { hppTotal = null; grossProfit = null; revenueTotal = Number(existing.total||0); }
        } else {
          revenueTotal = existing.revenue_total ?? Number(existing.total || 0);
          grossProfit = existing.gross_profit ?? ((hppTotal == null) ? null : (revenueTotal - Number(hppTotal)));
        }

        if (wasPaid) {
          await applyInventoryDeduction(id, items, "Baru saja");
          const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
          return json({ order: toOrder(row, tenantId), duplicate: true, message: "Pembayaran sudah dikonfirmasi sebelumnya." }, 200, cors);
        }

        await d1Run(db, `UPDATE orders SET payment_status='Lunas', order_status=CASE WHEN order_status='Menunggu Pembayaran' THEN 'Disiapkan Barista' ELSE order_status END,
              paid_at=COALESCE(paid_at,?), updated_at=?, hpp_total=?, revenue_total=?, gross_profit=?, payment_provider=COALESCE(NULLIF(payment_provider,''),'manual_qris'),
              payment_proof_status='approved', payment_verified_by=?, payment_verified_at=?, payment_rejection_reason=''
              WHERE tenant_id=? AND id=?`,
            now, now, hppTotal, revenueTotal, grossProfit, auth.user.id, now, tenantId, id);
        await d1Try(db, `INSERT INTO payments (tenant_id,id,order_id,method,amount,status,reference,created_at,provider,raw_status,verified_at,idempotency_key)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            tenantId, `PAY-${id}`, id, existing.payment, Number(existing.total||0), 'Lunas', existing.payment_reference, now, 'manual_qris', 'APPROVED_BY_OWNER', now, `manual:${tenantId}:${id}`);
        for (const p of perLine) {
          if (p.hppTotal == null && !p.hasRecipe) continue;
          await d1Try(db, `UPDATE order_items SET hpp_unit=?, hpp_total=?, recipe_snapshot_json=? WHERE tenant_id=? AND order_id=? AND product_id=?`,
            p.hppUnit, p.hppTotal, JSON.stringify(p.recipeSnapshot || []), tenantId, id, p.productId);
        }
        await applyInventoryDeduction(id, items, "Baru saja");
        await logOrderStatus(id, existing.order_status || 'Menunggu Pembayaran', 'Disiapkan Barista', 'owner', auth.user.id, 'Pembayaran manual QRIS diverifikasi owner; stok dipotong otomatis');

        const row = await d1First(db, "SELECT * FROM orders WHERE tenant_id=? AND id=?", tenantId, id);
        const hppNote = (hppTotal == null) ? " HPP belum bisa dihitung penuh karena sebagian resep/biaya bahan belum lengkap (tidak dikarang)." : "";
        return json({ order: toOrder(row, tenantId), message: `Pembayaran diverifikasi. Stok dipotong otomatis sesuai resep.${hppNote}` }, 200, cors);
      }

      // 21. Webhook dummy (idempotent). Real gateway: verify signature + use provider event id as idempotency key.
      if (path === "/api/payments/webhook" && method === "POST") {
        const token = String(env.WEBHOOK_TOKEN || "");
        if (token && request.headers.get("X-Webhook-Token") !== token) {
          return json({ error: "Webhook token tidak valid." }, 401, cors);
        }
        const body = await readJson(request);
        // Dummy mode: accept but do NOT mark paid without a verified provider signature.
        // Real integration path (Midtrans/Xendit): verify signature -> map order_id -> upsert payment by (provider, external_id) -> mark paid once -> deduct stock once.
        return json({
          received: true,
          mode: context.settings.paymentMode,
          note: "Webhook diterima. Mode saat ini: dummy (tidak auto-lunas tanpa verifikasi signature gateway). Untuk produksi: set MIDTRANS/XENDIT secret, verifikasi signature, lalu proses idempotent.",
          echoedKeys: Object.keys(body || {}).slice(0, 10),
        }, 200, cors);
      }

      // 22. Laporan keuangan (owner) - dihitung dari D1, tanpa angka hardcoded.
      if (path === "/api/owner/reports" && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        const denied = permissionError(auth, method, path, cors);
        if (denied) return denied;
        const period = String(url.searchParams.get("period") || "today");
        const now = Date.now();
        const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
        let since = startOfDay.getTime();
        let until = now;
        if (period === "7d") since = now - 7*24*3600*1000;
        else if (period === "30d") since = now - 30*24*3600*1000;
        else if (period === "month") { const d=new Date(); since = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
        else if (period === "all") since = 0;

        const rows = await d1All(db, `SELECT * FROM orders WHERE tenant_id=? AND created_at >= ? AND created_at <= ? ORDER BY created_at DESC`, tenantId, since, until);
        const paid = rows.filter(r => r.payment_status === 'Lunas');
        const revenue = paid.reduce((s,r)=>s + Number(r.revenue_total ?? r.total ?? 0), 0);
        const knownHpp = paid.filter(r => r.hpp_total !== null && r.hpp_total !== undefined);
        const hpp = knownHpp.reduce((s,r)=>s + Number(r.hpp_total||0), 0);
        const grossProfit = (knownHpp.length ? (revenue - hpp) : null);
        const ordersCount = rows.length;
        const paidCount = paid.length;
        const avgOrder = paidCount ? Math.round(revenue/paidCount) : 0;
        const unknownHppCount = paid.length - knownHpp.length;

        // top products (paid only)
        const productMap = new Map();
        for (const r of paid) {
          for (const it of parseItems(r)) {
            const k = it.productId || it.name;
            const cur = productMap.get(k) || { name: it.name, qty: 0, revenue: 0 };
            cur.qty += Number(it.qty||0); cur.revenue += Number(it.subtotal|| (it.price*it.qty)||0);
            productMap.set(k, cur);
          }
        }
        const topProducts = Array.from(productMap.values()).sort((a,b)=>b.revenue-a.revenue).slice(0,5);

        // daily series (last 7 days) from D1
        const series = [];
        for (let i=6;i>=0;i--) {
          const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-i);
          const ds = d.getTime(); const de = ds + 24*3600*1000;
          const dayPaid = paid.filter(r => Number(r.created_at||0) >= ds && Number(r.created_at||0) < de);
          const rev = dayPaid.reduce((s,r)=>s+Number(r.revenue_total ?? r.total ?? 0),0);
          series.push({ label: d.toLocaleDateString('id-ID',{weekday:'short'}), revenue: rev, orders: dayPaid.length });
        }

        return json({ report: {
          period, since, until,
          revenue, hpp: knownHpp.length ? hpp : null, grossProfit,
          netProfit: grossProfit, // no operating-expense table yet; show gross as net with note
          ordersCount, paidCount, avgOrder,
          unknownHppCount,
          note: unknownHppCount > 0
            ? `${unknownHppCount} transaksi lunas belum memiliki snapshot HPP lengkap (resep/biaya bahan belum diisi). Nilai HPP/profit tidak dikarang.`
            : "HPP dihitung dari snapshot resep & biaya bahan saat pembayaran dikonfirmasi.",
          topProducts, series,
        } }, 200, cors);
      }

      return json({ error: "Endpoint tidak ditemukan." }, 404, cors);
    } catch (error) {
      console.error("Worker API error:", error);
      return json({ error: "Terjadi kesalahan pada server." }, 500, cors);
    }
  },
};
