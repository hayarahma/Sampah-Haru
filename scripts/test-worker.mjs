// Pengujian Worker API lokal dengan D1 stub berbasis SQLite in-memory.
// Database SQLite asli TIDAK dibuka. Semua data uji dibuat di memori.
//
// Cara pakai: node scripts/test-worker.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker/index.js";
import { hashPassword } from "../src/worker/auth.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

function normalize(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}

function createD1Stub(db) {
  function makeStatement(sql, params = []) {
    const active = params.map(normalize);
    return {
      bind(...next) {
        return makeStatement(sql, next);
      },
      async all() {
        return { success: true, results: db.prepare(sql).all(...active) };
      },
      async first(column) {
        const rows = db.prepare(sql).all(...active);
        if (rows.length === 0) return null;
        return column ? rows[0][column] : rows[0];
      },
      async run() {
        const info = db.prepare(sql).run(...active);
        return {
          success: true,
          meta: {
            changes: info.changes,
            last_rowid: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(statements) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function createR2Stub() {
  const objects = new Map();
  return {
    async put(key, value, options = {}) {
      objects.set(key, { value, contentType: options.httpMetadata?.contentType });
    },
    async get(key) {
      const found = objects.get(key);
      if (!found) return null;
      return {
        body: found.value,
        httpMetadata: { contentType: found.contentType },
      };
    },
  };
}

const db = new DatabaseSync(":memory:");
db.exec(read("migrations/0001_initial_schema.sql"));
db.exec(read("seed/tenant-sampaharu.sql"));
db.exec(read("import/sampaharu-data.sql"));
// Apply safe additive migrations (same as production would). Ignore duplicate-column errors for idempotency.
for (const mig of ["migrations/0002_customer_auth_and_snapshots.sql", "migrations/0003_qris_manual_payment.sql", "migrations/0004_owner_main_role.sql", "migrations/0005_owner_username.sql", "migrations/0006_owner_staff_permissions.sql", "migrations/0007_owner_registration_requests.sql"]) {
  const sql = read(mig);
  for (const stmt of sql.split(/;\s*\n/).map(x=>x.trim()).filter(Boolean)) {
    try { db.exec(stmt); } catch (e) {
      if (!/duplicate column|already exists/i.test(String(e.message))) console.error(mig+' warn', e.message);
    }
  }
}

const now = Date.now();
db.prepare(
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`,
).run("tenantb", "tenantb", "Kopi Ayu", now);
db.prepare(
  `INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at)
   VALUES (?, ?, ?, 'dummy', 0)`,
).run("tenantb", "Kopi Ayu", "081200000000");
db.prepare(
  `INSERT INTO products
    (tenant_id, id, name, tag, description, price, category, available, visual, image)
   VALUES (?, ?, ?, '', '', ?, 'Signature Coffee', 1, '☕', '')`,
).run("tenantb", "ayu-latte", "Ayu Latte", 17000);

const passwordA = crypto.randomUUID();
const passwordB = crypto.randomUUID();
const hashA = await hashPassword(passwordA);
const hashB = await hashPassword(passwordB);
db.prepare(
  `INSERT INTO users (id, email, password_hash, name, status, created_at)
   VALUES (?, ?, ?, ?, 'active', ?)`,
).run("user-a", "owner-a@example.test", hashA, "Owner A", now);
db.prepare(
  `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at)
   VALUES (?, ?, 'owner', 'active', ?)`,
).run("sampaharu", "user-a", now);
db.prepare(
  `INSERT INTO users (id, email, password_hash, name, status, created_at)
   VALUES (?, ?, ?, ?, 'active', ?)`,
).run("user-b", "owner-b@example.test", hashB, "Owner B", now);
db.prepare(
  `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at)
   VALUES (?, ?, 'owner', 'active', ?)`,
).run("tenantb", "user-b", now);

const env = {
  DB: createD1Stub(db),
  ASSETS: createR2Stub(),
  DEFAULT_TENANT_ID: "sampaharu",
  PLATFORM_DOMAIN: "sampaharu.test",
  PAYMENT_MODE: "dummy",
  CORS_ORIGIN: "",
  OWNER_SESSION_SECRET: crypto.randomUUID(),
  // Uji alur pendaftaran publik (default produksi: nonaktif).
  OWNER_PUBLIC_REGISTRATION: "true",
  WEBHOOK_TOKEN: crypto.randomUUID(),
  VITE_WHATSAPP_NUMBER: "",
};

const passed = [];
function check(condition, label) {
  if (!condition) throw new Error(`Gagal: ${label}`);
  passed.push(label);
}

async function call(path, options = {}) {
  const headers = {};
  if (options.origin) headers.Origin = options.origin;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.webhookToken) headers["X-Webhook-Token"] = options.webhookToken;
  if (options.tenantHeader) headers["X-Tenant-ID"] = options.tenantHeader;

  const response = await worker.fetch(
    new Request(`https://api.test${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    options.env || env,
  );
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, headers: response.headers };
}
const originA = "https://sampaharu.sampaharu.test";
const originB = "https://tenantb.sampaharu.test";

// 1. Health
let result = await call("/api/health", { origin: originA });
check(result.status === 200 && result.data.database === "D1", "01 health D1");

// 4. Bootstrap customer
result = await call("/api/bootstrap", { origin: originA });
check(result.status === 200, "04 bootstrap customer");
check(result.data.products.length === 6, "04a produk lama tetap 6");
check(!("tenant_id" in result.data.products[0]), "04b tenant_id tidak dikirim ke frontend");
check(Array.isArray(result.data.flexSettings) && result.data.flexSettings.length === 5, "04c flex settings bentuk lama");
check(result.data.pageContents.length === 25, "04d page contents tetap 25");

// 2. Login Owner + password salah
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { email: "owner-a@example.test", password: passwordA },
});
check(result.status === 200 && result.data.token, "02 login owner");
let tokenA = result.data.token;
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { email: "owner-a@example.test", password: "salah" },
});
check(result.status === 401, "02a password salah ditolak");

// login dengan username (kolom username ditambahkan oleh runtime schema guard)
db.prepare("UPDATE users SET username = ? WHERE id = ?").run("owner-a", "user-a");
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { identifier: "owner-a", password: passwordA },
});
check(result.status === 200 && result.data.token, "02b login owner via username");
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { identifier: "owner-a", password: "salah" },
});
check(result.status === 401, "02c login username + password salah ditolak");

// Peran staff boleh masuk portal Owner, tetapi hanya sesuai izin yang diberikan.
const staffPassword = crypto.randomUUID();
db.prepare(
  `INSERT INTO users (id, email, username, password_hash, name, status, created_at)
   VALUES (?, ?, ?, ?, ?, 'active', ?)`,
).run("user-staff", "staff-a@example.test", "staff-a", await hashPassword(staffPassword), "Staff A", now);
db.prepare(
  `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at, permissions)
   VALUES (?, ?, 'staff', 'active', ?, '["reports"]')`,
).run("sampaharu", "user-staff", now);
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { identifier: "staff-a@example.test", password: staffPassword },
});
check(result.status === 200 && result.data.role === "staff" && result.data.isMain === false, "02d akun staff bisa login dengan izin terbatas");
let tokenStaff = result.data.token;
result = await call("/api/owner/session", { origin: originA, token: tokenStaff });
check(result.status === 200 && Array.isArray(result.data.permissions) && result.data.permissions.includes("reports"), "02d2 sesi staff memuat izin");
result = await call("/api/owner/accounts", { origin: originA, token: tokenStaff });
check(result.status === 403, "02d3 staff tidak bisa melihat/mengelola daftar akun");
result = await call("/api/products", {
  origin: originA, token: tokenStaff, method: "POST",
  body: { name: "Produk Staff", price: 10000 },
});
check(result.status === 403, "02d4 staff tanpa izin produk ditolak backend");
result = await call("/api/owner/reports?period=today", { origin: originA, token: tokenStaff });
check(result.status === 200, "02d5 staff dengan izin laporan bisa mengakses laporan");
result = await call("/api/owner/bootstrap", { origin: originA, token: tokenStaff });
check(
  result.status === 200 &&
    Array.isArray(result.data.products) &&
    result.data.orders.length === 0 &&
    result.data.transactions.length === 0 &&
    result.data.ingredients.length === 0 &&
    result.data.recipes.length === 0 &&
    result.data.stockMovements.length === 0 &&
    result.data.purchaseOrders.length === 0 &&
    result.data.resellerShipments.length === 0,
  "02d8 bootstrap staff tanpa izin bisnis tidak membocorkan data owner",
);
result = await call("/api/assets", {
  origin: originA, token: tokenStaff, method: "POST",
  body: { key: "private/staff.png", base64: "aGVsbG8=", contentType: "image/png" },
});
check(result.status === 403, "02d9 staff tanpa izin produk/menu/pengaturan tidak bisa upload aset");
result = await call("/api/owner/logout", { origin: originA, token: tokenStaff, method: "POST" });
check(result.status === 200, "02d6 logout staff mencabut sesi");
result = await call("/api/owner/session", { origin: originA, token: tokenStaff });
check(result.status === 401, "02d7 sesi staff yang logout tidak valid");

// Token demo lokal tidak pernah valid di server.
result = await call("/api/owner/session", { origin: originA, token: "demo-owner-token" });
check(result.status === 401, "02e token demo ditolak server");

// 3. Sesi Owner
result = await call("/api/owner/session", { origin: originA, token: tokenA });
check(result.status === 200 && result.data.ok === true, "03 sesi owner valid");

// 5. Owner bootstrap
result = await call("/api/owner/bootstrap", { origin: originA, token: tokenA });
check(result.status === 200, "05 owner bootstrap");
check(result.data.orders.length === 5 && result.data.transactions.length === 5, "05a riwayat 5 transaksi");
check(result.data.recipes.length === 4 && result.data.stockMovements.length === 4, "05b resep & riwayat stok");

// 7. Tambah produk
result = await call("/api/products", {
  origin: originA,
  token: tokenA,
  method: "POST",
  body: { name: "Produk Uji", price: 21000 },
});
check(result.status === 201 && result.data.product.name === "Produk Uji", "07 tambah produk");
const createdProductId = result.data.product.id;

// 6. Update produk
result = await call(`/api/products/${encodeURIComponent(createdProductId)}`, {
  origin: originA,
  token: tokenA,
  method: "PUT",
  body: { name: "Produk Uji Edit", price: 22000, available: false },
});
check(result.status === 200 && result.data.product.available === false, "06 update produk");

// 9. Opname stok
const stockBefore = db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", "kopi").stock;
result = await call("/api/ingredients/kopi", {
  origin: originA,
  token: tokenA,
  method: "PUT",
  body: { stock: stockBefore + 10 },
});
check(result.status === 200 && result.data.ingredient.stock === stockBefore + 10, "09 opname stok");
check(
  db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE tenant_id = ? AND source = 'Opname'").get("sampaharu").n >= 1,
  "09a riwayat opname tercatat",
);

// 10. Resep
result = await call(`/api/recipes/${encodeURIComponent(createdProductId)}`, {
  origin: originA,
  token: tokenA,
  method: "PUT",
  body: { items: [{ ingredientId: "kopi", amount: 12, unit: "g" }] },
});
check(result.status === 200 && result.data.ok === true, "10 update resep");
check(
  db.prepare("SELECT COUNT(*) AS n FROM recipes WHERE tenant_id = ? AND product_id = ?").get("sampaharu", createdProductId).n === 1,
  "10a resep tersimpan",
);

// 11. Checkout
result = await call("/api/orders", {
  origin: originA,
  method: "POST",
  body: {
    customer: "Customer Uji",
    phone: "081234567890",
    payment: "QRIS",
    note: "Tes checkout",
    pickup: "Ambil di outlet",
    items: [{ productId: "kopi-susu-gula-aren", qty: 1, options: "Dingin" }],
  },
});
check(result.status === 201 && result.data.order.id === "#TRX-049", "11 checkout");
const newOrderId = result.data.order.id;
check(result.data.order.total === 16000, "11a total produk");
check(result.data.order.whatsappLink.startsWith("https://wa.me/"), "11b link WhatsApp");

// Ambil stok sebelum pembayaran untuk verifikasi potong stok.
const beforePay = Object.fromEntries(
  ["kopi", "susu", "gula", "es"].map((id) => [
    id,
    db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", id).stock,
  ]),
);

// 12. Bayar + potong stok
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}/pay`, {
  origin: originA,
  method: "POST",
});
check(result.status === 200 && result.data.order.paymentStatus === "Lunas", "12 pembayaran dummy");
check(result.data.order.status === "Disiapkan Barista", "12a status berubah");
const expectedDeduction = { kopi: 18, susu: 150, gula: 20, es: 120 };
for (const [id, amount] of Object.entries(expectedDeduction)) {
  const after = db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", id).stock;
  check(after === beforePay[id] - amount, `12b stok ${id} terpotong ${amount}`);
}
check(
  db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE tenant_id = ? AND source = ?").get("sampaharu", "#TRX-049").n === 4,
  "12c empat mutasi stok tercatat",
);

// Pembayaran kedua tidak memotong stok dua kali.
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}/pay`, {
  origin: originA,
  method: "POST",
});
check(result.status === 200 && result.data.order.paymentStatus === "Lunas", "12d pembayaran ulang aman (idempotent)");
const afterPayAgain = db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", "kopi").stock;
check(afterPayAgain === beforePay["kopi"] - 18, "12e stok tidak dipotong dua kali");

// 13. Status pesanan publik
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}/status`, { origin: originA });
check(result.status === 200 && result.data.order.id === newOrderId, "13 status pesanan");

// 14. Update status owner
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}/status`, {
  origin: originA,
  token: tokenA,
  method: "PATCH",
  body: { status: "Diproses" },
});
check(result.status === 200 && result.data.order.status === "Diproses", "14 update status owner");

// 15. Edit transaksi owner
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}`, {
  origin: originA,
  token: tokenA,
  method: "PATCH",
  body: {
    customer: "Customer Uji Edit",
    phone: "081234567890",
    payment: "Tunai",
    paymentStatus: "Lunas",
    orderStatus: "Diproses",
    note: "Catatan edit owner",
  },
});
check(result.status === 200 && result.data.changes.length > 0, "15 edit transaksi owner");

// 16. PO diterima menambah stok gula
const gulaBefore = db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", "gula").stock;
result = await call("/api/purchase-orders/PO-089", {
  origin: originA,
  token: tokenA,
  method: "PATCH",
  body: { status: "Diterima" },
});
check(result.status === 200 && result.data.purchaseOrder.status === "Diterima", "16 update PO");
const gulaAfter = db.prepare("SELECT stock FROM ingredients WHERE tenant_id = ? AND id = ?").get("sampaharu", "gula").stock;
check(gulaAfter === gulaBefore + 3000, "16a stok gula bertambah dari PO");
check(
  db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE tenant_id = ? AND id = ?").get("sampaharu", "SM-PO-PO-089").n === 1,
  "16b mutasi PO tercatat",
);

// 17. Pengiriman reseller
result = await call("/api/reseller-shipments", {
  origin: originA,
  token: tokenA,
  method: "POST",
  body: {
    reseller: "Reseller Uji",
    item: "Orangecano",
    amount: 10,
    unit: "cup",
    shippedAt: "01 Dec 2026",
    status: "Dikirim",
  },
});
check(result.status === 201 && result.data.shipment.id === "#RS-015", "17 tambah reseller");

// 18. Update status reseller
result = await call("/api/reseller-shipments/RS-015", {
  origin: originA,
  token: tokenA,
  method: "PATCH",
  body: { status: "Diterima" },
});
check(result.status === 200 && result.data.shipment.status === "Diterima", "18 update reseller");

// 19. Teks halaman
result = await call("/api/page-contents", {
  origin: originA,
  token: tokenA,
  method: "POST",
  body: { pageKey: "/", title: "Sampaharu Coffee Uji", subtitle: "Subtitle", body: "Isi" },
});
check(result.status === 200 && result.data.pageContent.title === "Sampaharu Coffee Uji", "19 simpan page content");

// 20. Flex settings + tenant_settings
result = await call("/api/bootstrap", { origin: originA });
const sections = result.data.flexSettings.map((section) => section.map((field) => [...field]));
sections[0][0][1] = "Sampaharu Coffee Uji";
result = await call("/api/flex-settings", {
  origin: originA,
  token: tokenA,
  method: "PUT",
  body: { sections },
});
check(result.status === 200 && result.data.ok === true, "20 simpan flex settings");
check(
  db.prepare("SELECT brand_name FROM tenant_settings WHERE tenant_id = ?").get("sampaharu").brand_name === "Sampaharu Coffee Uji",
  "20a tenant_settings mengikuti branding",
);
result = await call("/api/bootstrap", { origin: originA });
check(result.data.flexSettings[0][0][1] === "Sampaharu Coffee Uji", "20b bootstrap memakai tenant_settings");

// 21. Webhook
result = await call("/api/payments/webhook", {
  origin: originA,
  method: "POST",
  webhookToken: env.WEBHOOK_TOKEN,
  body: { event: "test" },
});
check(result.status === 200 && result.data.received === true, "21 webhook token benar");
result = await call("/api/payments/webhook", {
  origin: originA,
  method: "POST",
  webhookToken: "salah",
  body: { event: "test" },
});
check(result.status === 401, "21a webhook token salah ditolak");

// R2 upload & akses
const tinyBase64 = btoa("gambar-uji");
result = await call("/api/assets", {
  origin: originA,
  token: tokenA,
  method: "POST",
  body: { key: "uji.txt", base64: tinyBase64, contentType: "text/plain" },
});
check(result.status === 201 && result.data.url.includes("/api/assets/sampaharu/"), "R2 upload");
const assetPath = result.data.url;
result = await call("/api/assets", {
  origin: originA,
  token: tokenA,
  method: "POST",
  body: { key: "rusak.txt", base64: "!!!bukan-base64!!!", contentType: "text/plain" },
});
check(result.status === 400, "R2 menolak base64 invalid");
const assetResponse = await worker.fetch(
  new Request(`https://api.test${assetPath}`, { headers: { Origin: originA } }),
  env,
);
const assetText = await assetResponse.text();
check(assetResponse.status === 200 && assetText === "gambar-uji", "R2 asset dapat diakses");
result = await call("/api/assets/sampaharu/uji.txt", { origin: originB });
check(result.status === 404, "R2 asset tenant lain ditolak");

// 8. Hapus produk uji
result = await call(`/api/products/${encodeURIComponent(createdProductId)}`, {
  origin: originA,
  token: tokenA,
  method: "DELETE",
});
check(result.status === 200 && result.data.ok === true, "08 hapus produk");
check(
  db.prepare("SELECT COUNT(*) AS n FROM recipes WHERE tenant_id = ? AND product_id = ?").get("sampaharu", createdProductId).n === 0,
  "08a resep produk terhapus",
);

// Isolasi tenant B
result = await call("/api/owner/login", {
  origin: originB,
  method: "POST",
  body: { email: "owner-b@example.test", password: passwordB },
});
check(result.status === 200 && result.data.token, "tenant B login");
const tokenB = result.data.token;
result = await call("/api/owner/bootstrap", { origin: originB, token: tokenB });
check(result.status === 200 && result.data.products.length === 1 && result.data.products[0].id === "ayu-latte", "isolasi A: B hanya lihat data B");
result = await call(`/api/products/${encodeURIComponent("kopi-susu-gula-aren")}`, {
  origin: originB,
  token: tokenB,
  method: "PUT",
  body: { price: 1 },
});
check(result.status === 404, "isolasi B: token B tidak bisa ubah produk A");
result = await call(`/api/orders/${encodeURIComponent(newOrderId)}/status`, { origin: originB, token: tokenB });
check(result.status === 404, "isolasi C: order A tidak terlihat B");
result = await call("/api/bootstrap", { origin: originA, tenantHeader: "tenantb" });
check(result.data.products.length === 6, "isolasi D: header tenant dari client diabaikan");

// Pencabutan sesi
result = await call("/api/owner/logout", { origin: originA, token: tokenA, method: "POST" });
check(result.status === 200 && result.data.ok === true, "logout mencabut sesi");
result = await call("/api/owner/session", { origin: originA, token: tokenA });
check(result.status === 401, "token tercabut ditolak");

// login ulang tenant A untuk pengujian lanjutan
result = await call("/api/owner/login", {
  origin: originA,
  method: "POST",
  body: { email: "owner-a@example.test", password: passwordA },
});
check(result.status === 200 && result.data.token, "login ulang owner A");
tokenA = result.data.token;

// --- Fitur akun Owner baru (multi-owner max 5, Main Owner, register/login) ---
db.prepare(
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`,
).run("tenantc", "tenantc", "Kopi C", now);
db.prepare(
  `INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at)
   VALUES (?, ?, ?, 'dummy', 0)`,
).run("tenantc", "Kopi C", "081200000001");
const originC = "https://tenantc.sampaharu.test";

// Default produksi: pendaftaran publik Owner MATI, akun hanya lewat Main Owner/admin.
const envNoPublicRegistration = { ...env, OWNER_PUBLIC_REGISTRATION: "" };
result = await call("/api/owner/registration-status", { origin: originC, env: envNoPublicRegistration });
check(
  result.status === 200 && result.data.publicRegistration === false && result.data.canRegister === false,
  "reg-status: pendaftaran publik default nonaktif",
);
result = await call("/api/owner/register", {
  origin: originC, method: "POST", env: envNoPublicRegistration,
  body: { name: "Publik", email: "publik@c.test", password: "PasswordPublik1!" },
});
check(result.status === 403, "register publik ditolak saat OWNER_PUBLIC_REGISTRATION mati");
result = await call("/api/owner/register-first", {
  origin: originC, method: "POST", env: envNoPublicRegistration,
  body: { name: "Publik", email: "publik2@c.test", password: "PasswordPublik2!" },
});
check(result.status === 403, "register-first ditolak saat OWNER_PUBLIC_REGISTRATION mati");

result = await call("/api/owner/registration-status", { origin: originC });
check(result.status === 200 && result.data.canRegister === true && result.data.activeCount === 0, "reg-status: tenant kosong bisa daftar");

result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: "short", name: "Main" },
});
check(result.status === 400, "register tolak password pendek");

const passC1 = "PasswordC1!";
result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: passC1, name: "Main Owner" },
});
check(result.status === 201 && result.data.token && result.data.isMain === true, "register-first sukses (jadi Main Owner)");
let tokenC1 = result.data.token;

result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "second@c.test", password: "PasswordC2!", name: "X" },
});
check(result.status === 409, "register-first ditolak jika sudah ada owner");

result = await call("/api/owner/login", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: passC1 },
});
check(result.status === 200 && result.data.token, "login ulang owner pertama berhasil");
tokenC1 = result.data.token;

result = await call("/api/owner/accounts", { origin: originC, token: tokenC1 });
check(result.status === 200 && result.data.owners.length === 1 && result.data.maxOwners === 5, "accounts list awal 1/5");
const ownerC1Id = result.data.owners[0].id;
check(result.data.owners[0].isCurrent === true && result.data.owners[0].isMain === true, "akun pertama adalah Main Owner & current");

// Akun tambahan dibuat Main Owner; pendaftaran publik hanya menghasilkan pending.
result = await call("/api/owner/accounts", {
  origin: originC, token: tokenC1, method: "POST",
  body: { name: "Owner Dua", email: "c2@c.test", password: "Password2!" },
});
check(result.status === 201 && result.data.activeCount === 2, "Main Owner menambah akun kedua langsung aktif");

// login owner kedua
result = await call("/api/owner/login", { origin: originC, method: "POST", body: { email: "c2@c.test", password: "Password2!" } });
check(result.status === 200 && result.data.token, "login owner kedua berhasil");
const tokenC2 = result.data.token;

// owner biasa tidak boleh kelola akun
result = await call("/api/owner/accounts", { origin: originC, token: tokenC2, method: "POST", body: { name: "X", email: "x@c.test", password: "PasswordX1!" } });
check(result.status === 403, "owner biasa tidak bisa tambah akun");
result = await call(`/api/owner/accounts/${encodeURIComponent(ownerC1Id)}`, { origin: originC, token: tokenC2, method: "PATCH", body: { name: "Hack", email: "first@c.test" } });
check(result.status === 403, "owner biasa tidak bisa edit Main Owner/akun lain");
result = await call(`/api/owner/accounts/${encodeURIComponent(ownerC1Id)}`, { origin: originC, token: tokenC2, method: "DELETE" });
check(result.status === 403, "owner biasa tidak bisa hapus Main Owner/akun lain");

// lanjut sampai 5 akun, seluruhnya dibuat Main Owner
result = await call("/api/owner/accounts", { origin: originC, token: tokenC1, method: "POST", body: { name: "Owner 3", email: "c3@c.test", password: "Password3!" } });
check(result.status === 201 && result.data.activeCount === 3, "akun ketiga langsung aktif");
result = await call("/api/owner/accounts", { origin: originC, token: tokenC1, method: "POST", body: { name: "Owner 4", email: "c4@c.test", password: "Password4!" } });
check(result.status === 201 && result.data.activeCount === 4, "akun keempat langsung aktif");

// dua penambahan bersamaan saat sudah 4 akun -> maksimal hanya 1 yang berhasil (total tetap 5)
const [raceA, raceB] = await Promise.all([
  call("/api/owner/accounts", { origin: originC, token: tokenC1, method: "POST", body: { name: "Race 5A", email: "race5a@c.test", password: "Password5A!" } }),
  call("/api/owner/accounts", { origin: originC, token: tokenC1, method: "POST", body: { name: "Race 5B", email: "race5b@c.test", password: "Password5B!" } }),
]);
const raceStatuses = [raceA.status, raceB.status].sort();
check(raceStatuses[0] === 201 && raceStatuses[1] === 409, "dua penambahan bersamaan di slot ke-5 hanya 1 berhasil dan 1 ditolak");
const activeC = db.prepare("SELECT COUNT(*) AS n FROM tenant_members WHERE tenant_id = ? AND status = 'active'").get("tenantc").n;
check(activeC === 5, "total akun owner aktif tidak melebihi 5 setelah pendaftaran bersamaan");

// pendaftaran ke-6 ditolak
result = await call("/api/owner/register", {
  origin: originC, method: "POST",
  body: { name: "Keenam", email: "c6@c.test", username: "c6user", password: "Password6!" },
});
check(result.status === 409, "permintaan pendaftaran publik ke-6 ditolak (max 5)");

// tenant lain tidak ikut terhitung kuota tenantc
db.prepare(`INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at) VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`).run("tenantd", "tenantd", "Kopi D", now);
db.prepare(`INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at) VALUES (?, ?, ?, 'dummy', 0)`).run("tenantd", "Kopi D", "081200000002");
const originD = "https://tenantd.sampaharu.test";
const [dRace1, dRace2] = await Promise.all([
  call("/api/owner/register-first", { origin: originD, method: "POST", body: { name: "D1", email: "d1@d.test", password: "PasswordD1!" } }),
  call("/api/owner/register-first", { origin: originD, method: "POST", body: { name: "D2", email: "d2@d.test", password: "PasswordD2!" } }),
]);
const dStatuses = [dRace1.status, dRace2.status].sort();
check(dStatuses[0] === 201 && dStatuses[1] === 409, "kuota tenant lain terpisah & pendaftaran pertama bersamaan hanya menghasilkan 1 Main Owner");
const mainCountD = db.prepare("SELECT COUNT(*) AS n FROM tenant_members WHERE tenant_id = ? AND status = 'active' AND is_main = 1").get("tenantd").n;
check(mainCountD === 1, "dua pendaftaran bersamaan di tenant baru hanya menghasilkan tepat 1 Main Owner");

result = await call(`/api/owner/accounts/${encodeURIComponent(ownerC1Id)}`, {
  origin: originC, token: tokenC1, method: "DELETE",
});
check(result.status === 400, "Main Owner tidak bisa hapus diri sendiri");

// ganti password: verifikasi password lama
result = await call("/api/owner/change-password", {
  origin: originC, token: tokenC1, method: "POST",
  body: { currentPassword: "salah", newPassword: "PasswordC1Baru!" },
});
check(result.status === 401, "ganti password tolak password lama salah");

result = await call("/api/owner/change-password", {
  origin: originC, token: tokenC1, method: "POST",
  body: { currentPassword: passC1, newPassword: "PasswordC1Baru!" },
});
check(result.status === 200 && result.data.ok === true, "ganti password sukses");

result = await call("/api/owner/login", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: passC1 },
});
check(result.status === 401, "password lama tidak berlaku lagi");

result = await call("/api/owner/login", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: "PasswordC1Baru!" },
});
check(result.status === 200 && result.data.token, "login dengan password baru berhasil");
tokenC1 = result.data.token;

// Main Owner bisa edit owner lain, tidak boleh ubah role Main Owner
result = await call("/api/owner/accounts", { origin: originC, token: tokenC1 });
const editTarget = result.data.owners.find((o) => !o.isCurrent);
result = await call(`/api/owner/accounts/${encodeURIComponent(editTarget.id)}`, {
  origin: originC, token: tokenC1, method: "PATCH", body: { name: "Nama Edit", email: editTarget.email }
});
check(result.status === 200 && result.data.owners.some(o => o.id === editTarget.id && o.name === "Nama Edit"), "Main Owner bisa edit akun Owner lain");

result = await call(`/api/owner/accounts/${encodeURIComponent(editTarget.id)}`, {
  origin: originC, token: tokenC1, method: "PATCH", body: { name: "Nama Edit", email: editTarget.email, role: "main_owner" }
});
check(result.status === 400, "PATCH menolak perubahan role Main Owner");

// Main Owner bisa nonaktifkan & aktifkan kembali akun owner lain (mencabut sesi saat nonaktif)
const targetLogin = await call("/api/owner/login", { origin: originC, method: "POST", body: { email: "c3@c.test", password: "Password3!" } });
const c3Id = result.data?.owners?.find((o) => o.email === "c3@c.test")?.id || (await call("/api/owner/accounts", { origin: originC, token: tokenC1 })).data.owners.find((o) => o.email === "c3@c.test").id;
const tokenC3 = targetLogin.data.token;
result = await call(`/api/owner/accounts/${encodeURIComponent(c3Id)}`, {
  origin: originC, token: tokenC1, method: "PATCH", body: { name: "Owner 3", email: "c3@c.test", status: "disabled" }
});
check(result.status === 200 && result.data.activeCount === 4 && result.data.inactiveOwners.length === 1, "Main Owner bisa nonaktifkan akun Owner lain");
result = await call("/api/owner/session", { origin: originC, token: tokenC3 });
check(result.status === 401, "sesi akun yang dinonaktifkan langsung dicabut");
result = await call(`/api/owner/accounts/${encodeURIComponent(c3Id)}`, {
  origin: originC, token: tokenC1, method: "PATCH", body: { name: "Owner 3", email: "c3@c.test", status: "active" }
});
check(result.status === 200 && result.data.activeCount === 5, "Main Owner bisa mengaktifkan kembali akun Owner");

// hapus owner lain boleh (Main Owner only)
result = await call(`/api/owner/accounts/${encodeURIComponent(editTarget.id)}`, {
  origin: originC, token: tokenC1, method: "DELETE",
});
check(result.status === 200 && result.data.owners.length === 4, "Main Owner bisa hapus Owner lain (sesi dicabut)");

// sesi akun terhapus tidak bisa dipakai lagi (pakai token owner kedua yg sudah dihapus? owner kedua masih aktif)
// buat owner sementara lalu hapus
result = await call("/api/owner/accounts", { origin: originC, token: tokenC1, method: "POST", body: { name:"Temp", email:"temp@c.test", password:"PasswordTemp1!" } });
const tempId = result.data.owners.find(o=>o.email==="temp@c.test").id;
const tempLogin = await call("/api/owner/login", { origin: originC, method:"POST", body:{ email:"temp@c.test", password:"PasswordTemp1!" } });
const tokenTemp = tempLogin.data.token;
result = await call(`/api/owner/accounts/${encodeURIComponent(tempId)}`, { origin: originC, token: tokenC1, method:"DELETE" });
check(result.status === 200, "hapus akun temp sukses");
result = await call("/api/owner/session", { origin: originC, token: tokenTemp });
check(result.status === 401, "sesi akun yang dihapus dicabut");

// Main Owner membuat akun dengan username; akun bisa login via username
result = await call("/api/owner/accounts", {
  origin: originC, token: tokenC1, method: "POST",
  body: { name: "User Name", email: "uname@c.test", password: "PasswordU1!", username: "uname1" },
});
check(result.status === 201, "Main Owner tambah akun dengan username");
check(result.data.owners.some((o) => o.username === "uname1"), "username tersimpan & tampil di daftar akun");
result = await call("/api/owner/login", {
  origin: originC, method: "POST",
  body: { identifier: "uname1", password: "PasswordU1!" },
});
check(result.status === 200 && result.data.token, "akun baru bisa login via username");
const unameId = (await call("/api/owner/accounts", { origin: originC, token: tokenC1 })).data.owners.find((o) => o.username === "uname1").id;
result = await call(`/api/owner/accounts/${encodeURIComponent(unameId)}`, { origin: originC, token: tokenC1, method: "DELETE" });
check(result.status === 200, "hapus akun username (cleanup) sukses");

// tidak bisa hapus Main Owner
result = await call(`/api/owner/accounts/${encodeURIComponent(ownerC1Id)}`, { origin: originC, token: tokenC1, method: "DELETE" });
check(result.status === 400, "Main Owner tidak bisa dihapus");


// --- Akun Staff (maks 5: 1 Main Owner + 4 Staff), izin, undangan, reset password ---
db.prepare(
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`,
).run("tenante", "tenante", "Kopi E", now);
db.prepare(
  `INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at)
   VALUES (?, ?, ?, 'dummy', 0)`,
).run("tenante", "Kopi E", "081200000003");
const originE = "https://tenante.sampaharu.test";

result = await call("/api/owner/register-first", {
  origin: originE, method: "POST",
  body: { name: "Main E", email: "main@e.test", password: "PasswordMainE1!" },
});
check(result.status === 201 && result.data.isMain === true, "staff: Main Owner pertama dibuat");
let tokenE1 = result.data.token;

result = await call("/api/owner/login", {
  origin: originE, method: "POST",
  body: { identifier: "tidak-ada@e.test", password: "PasswordMainE1!" },
});
check(result.status === 404 && /belum terdaftar/i.test(result.data.error), "staff: email tidak terdaftar memberi pesan jelas");

result = await call("/api/owner/accounts", {
  origin: originE, token: tokenE1, method: "POST",
  body: {
    name: "Staff Satu", email: "staff1@e.test", username: "staff1",
    password: "PasswordStaff1!", permissions: ["transactions", "reports"],
  },
});
check(result.status === 201 && result.data.activeCount === 2, "staff: Main Owner menambah Staff (2/5)");
check(
  result.data.owners.some((o) => o.username === "staff1" && o.role === "staff" && o.permissions.includes("reports")),
  "staff: role dan izin tersimpan",
);
const staff1Id = result.data.owners.find((o) => o.username === "staff1").id;

result = await call("/api/owner/login", {
  origin: originE, method: "POST",
  body: { identifier: "staff1", password: "PasswordStaff1!" },
});
check(result.status === 200 && result.data.role === "staff" && result.data.isMain === false, "staff: login via username berhasil");
let tokenStaff1 = result.data.token;

result = await call("/api/owner/accounts", { origin: originE, token: tokenStaff1 });
check(result.status === 403, "staff: tidak bisa membuka menu akun");
result = await call("/api/owner/accounts", {
  origin: originE, token: tokenStaff1, method: "POST",
  body: { name: "Hack", email: "hack@e.test", password: "PasswordHack1!" },
});
check(result.status === 403, "staff: tidak bisa membuat akun baru");
result = await call("/api/products", {
  origin: originE, token: tokenStaff1, method: "POST",
  body: { name: "Produk Terlarang", price: 12000 },
});
check(result.status === 403, "staff: izin produk tidak diberikan -> ditolak backend");
result = await call("/api/owner/reports?period=today", { origin: originE, token: tokenStaff1 });
check(result.status === 200, "staff: izin laporan diberikan -> laporan bisa diakses");

// Main Owner mereset password Staff tanpa menghapus akun.
result = await call(`/api/owner/accounts/${encodeURIComponent(staff1Id)}`, {
  origin: originE, token: tokenE1, method: "PATCH",
  body: { name: "Staff Satu", email: "staff1@e.test", username: "staff1", password: "PasswordStaff1Baru!" },
});
check(result.status === 200, "staff: Main Owner bisa reset password Staff");
result = await call("/api/owner/login", {
  origin: originE, method: "POST",
  body: { identifier: "staff1", password: "PasswordStaff1!" },
});
check(result.status === 401, "staff: password lama tidak berlaku setelah reset");
result = await call("/api/owner/login", {
  origin: originE, method: "POST",
  body: { identifier: "staff1", password: "PasswordStaff1Baru!" },
});
check(result.status === 200, "staff: login dengan password hasil reset berhasil");
tokenStaff1 = result.data.token;

// Main Owner mengubah izin Staff; backend langsung menegakkan izin baru.
result = await call(`/api/owner/accounts/${encodeURIComponent(staff1Id)}`, {
  origin: originE, token: tokenE1, method: "PATCH",
  body: { name: "Staff Satu", email: "staff1@e.test", username: "staff1", permissions: ["stock"] },
});
check(result.status === 200 && result.data.owners.find((o) => o.id === staff1Id).permissions.includes("stock"), "staff: izin Staff bisa diubah");
result = await call("/api/owner/reports?period=today", { origin: originE, token: tokenStaff1 });
check(result.status === 403, "staff: izin laporan yang dicabut langsung ditolak");

// Undangan sekali pakai: hanya Main Owner yang bisa membuat.
result = await call("/api/owner/invites", {
  origin: originE, token: tokenE1, method: "POST",
  body: { permissions: ["stock", "recipes"], expiresInHours: 24 },
});
check(result.status === 201 && result.data.invite.code, "undangan: Main Owner membuat kode undangan");
const inviteCode = result.data.invite.code;
result = await call("/api/owner/invites", {
  origin: originE, token: tokenStaff1, method: "POST",
  body: { permissions: ["stock"] },
});
check(result.status === 403, "undangan: Staff tidak bisa membuat undangan");
result = await call(`/api/owner/invite-info?code=${encodeURIComponent(inviteCode)}`, { origin: originE });
check(result.status === 200 && result.data.valid === true && result.data.permissions.includes("stock"), "undangan: kode valid dan izin terbaca");
result = await call("/api/owner/register-invite", {
  origin: originE, method: "POST",
  body: {
    code: inviteCode, name: "Staff Undangan", email: "staff2@e.test",
    username: "staff2", password: "PasswordStaff2!",
  },
});
check(result.status === 201 && result.data.role === "staff" && result.data.isMain === false, "undangan: pendaftaran Staff lewat undangan berhasil");
check((await call("/api/owner/accounts", { origin: originE, token: tokenE1 })).data.activeCount === 3, "undangan: total akun menjadi 3/5");
result = await call("/api/owner/register-invite", {
  origin: originE, method: "POST",
  body: {
    code: inviteCode, name: "Staff Ganda", email: "staff2b@e.test",
    username: "staff2b", password: "PasswordStaff2B!",
  },
});
check(result.status === 410, "undangan: kode tidak bisa dipakai dua kali");
result = await call("/api/owner/register-invite", {
  origin: originE, method: "POST",
  body: {
    code: "kode-palsu-tidak-valid", name: "Penyusup", email: "penyusup@e.test",
    username: "penyusup", password: "PasswordPenyusup1!",
  },
});
check(result.status === 410, "undangan: kode palsu ditolak");

// Isi sampai 5 akun lalu pastikan akun keenam ditolak.
result = await call("/api/owner/accounts", {
  origin: originE, token: tokenE1, method: "POST",
  body: { name: "Staff Tiga", email: "staff3@e.test", username: "staff3", password: "PasswordStaff3!", permissions: ["stock"] },
});
check(result.status === 201, "staff: akun ke-4 ditambahkan");
result = await call("/api/owner/accounts", {
  origin: originE, token: tokenE1, method: "POST",
  body: { name: "Staff Empat", email: "staff4@e.test", username: "staff4", password: "PasswordStaff4!", permissions: ["stock"] },
});
check(result.status === 201, "staff: akun ke-5 ditambahkan");
check((await call("/api/owner/accounts", { origin: originE, token: tokenE1 })).data.activeCount === 5, "staff: kapasitas tepat 5/5");
result = await call("/api/owner/accounts", {
  origin: originE, token: tokenE1, method: "POST",
  body: { name: "Staff Kelima", email: "staff5@e.test", username: "staff5", password: "PasswordStaff5!", permissions: ["stock"] },
});
check(result.status === 409, "staff: akun keenam ditolak (maks 5)");
result = await call("/api/owner/invites", {
  origin: originE, token: tokenE1, method: "POST",
  body: { permissions: ["stock"] },
});
check(result.status === 409, "undangan: tidak bisa dibuat saat kapasitas penuh");

// Nonaktifkan Staff: login ditolak, sesi dicabut, kuota kembali terbuka.
result = await call(`/api/owner/accounts/${encodeURIComponent(staff1Id)}`, {
  origin: originE, token: tokenE1, method: "PATCH",
  body: { name: "Staff Satu", email: "staff1@e.test", username: "staff1", status: "disabled" },
});
check(result.status === 200 && result.data.activeCount === 4, "staff: akun dinonaktifkan");
result = await call("/api/owner/session", { origin: originE, token: tokenStaff1 });
check(result.status === 401, "staff: sesi akun nonaktif langsung dicabut");
result = await call("/api/owner/login", {
  origin: originE, method: "POST",
  body: { identifier: "staff1", password: "PasswordStaff1Baru!" },
});
check(result.status === 403 && /dinonaktifkan/i.test(result.data.error), "staff: login akun nonaktif memberi pesan jelas");

// Hapus Staff tidak menghapus data bisnis dan tidak bisa menghapus Main Owner.
result = await call(`/api/owner/accounts/${encodeURIComponent(staff1Id)}`, {
  origin: originE, token: tokenE1, method: "DELETE",
});
check(result.status === 200, "staff: akun Staff dihapus");
const mainE = (await call("/api/owner/accounts", { origin: originE, token: tokenE1 })).data.owners.find((o) => o.isMain);
result = await call(`/api/owner/accounts/${encodeURIComponent(mainE.id)}`, {
  origin: originE, token: tokenE1, method: "DELETE",
});
check(result.status === 400, "staff: Main Owner tidak bisa dihapus");
const membersE = db.prepare("SELECT COUNT(*) AS n FROM tenant_members WHERE tenant_id = 'tenante' AND status = 'active'").get().n;
check(membersE === 4, "staff: jumlah akun aktif kembali 4 setelah penghapusan");


// --- Autentikasi customer nyata (registrasi, sesi, order, logout) ---
const customerPassword = "PasswordCust1!";
result = await call("/api/customer/register", {
  origin: originA, method: "POST",
  body: { name: "Customer A", email: "customer-a@example.test", password: customerPassword, phone: "081200000099" },
});
check(result.status === 201 && result.data.token && result.data.customer?.email === "customer-a@example.test", "customer register berhasil");
let customerToken = result.data.token;

result = await call("/api/customer/session", { origin: originA, token: customerToken });
check(result.status === 200 && result.data.customer?.email === "customer-a@example.test", "sesi customer valid");

result = await call("/api/customer/orders", { origin: originA, token: customerToken });
check(result.status === 200 && Array.isArray(result.data.orders), "customer bisa membaca order miliknya");

result = await call("/api/customer/logout", { origin: originA, token: customerToken, method: "POST" });
check(result.status === 200 && result.data.ok === true, "customer logout sukses");
result = await call("/api/customer/session", { origin: originA, token: customerToken });
check(result.status === 401, "sesi customer dicabut setelah logout");

result = await call("/api/customer/login", {
  origin: originA, method: "POST",
  body: { email: "customer-a@example.test", password: "salah" },
});
check(result.status === 401, "customer login password salah ditolak");
result = await call("/api/customer/login", {
  origin: originA, method: "POST",
  body: { email: "customer-a@example.test", password: customerPassword },
});
check(result.status === 200 && result.data.token, "customer login berhasil");
customerToken = result.data.token;

// --- QRIS manual + bukti transfer + verifikasi owner (tenant-scoped) ---
result = await call("/api/owner/payment-settings", {
  origin: originA, token: tokenA, method: "PUT",
  body: { qrisEnabled: true, qrisMerchantName: "Sampaharu A", qrisInstructions: "Scan lalu upload bukti", qrisImageBase64: Buffer.from("fakepng").toString("base64"), qrisImageContentType: "image/png" },
});
check(result.status === 200 && result.data.paymentSettings.qrisEnabled === true, "QRIS setting tersimpan");

result = await call("/api/payment-settings", { origin: originA });
check(result.status === 200 && result.data.paymentSettings.qrisImageUrl.includes("/api/assets/"), "QRIS publik tenant A tersedia");

// buat order untuk bukti bayar
result = await call("/api/orders", {
  origin: originA, method: "POST",
  body: { customer: "QRIS Cust", phone: "081299990000", payment: "QRIS Manual", note: "tes qris", pickup: "Ambil", items: [{ productId: "kopi-susu-gula-aren", qty: 1, options: "Dingin" }] },
});
check(result.status === 201, "QRIS order dibuat");
const qrisOrderId = result.data.order.id;

const proof = Buffer.from("bukti-transfer").toString("base64");
result = await call(`/api/orders/${encodeURIComponent(qrisOrderId)}/payment-proof`, {
  origin: originA, method: "POST",
  body: { dataBase64: proof, contentType: "image/png", phone: "081299990000" },
});
check(result.status === 200 && result.data.order.paymentProofStatus === "pending", "Bukti transfer diunggah (pending)");

result = await call(`/api/owner/orders/${encodeURIComponent(qrisOrderId)}/payment-proof`, { origin: originA, token: tokenA });
check(result.status === 200, "Owner bisa lihat bukti transfer");

// tenant B tidak boleh lihat bukti tenant A
result = await call(`/api/owner/orders/${encodeURIComponent(qrisOrderId)}/payment-proof`, { origin: originB, token: tokenB });
check(result.status === 404 || result.status === 401 || result.status === 403, "Tenant B tidak bisa akses bukti tenant A");

const stokBeforeApprove = db.prepare("SELECT stock FROM ingredients WHERE tenant_id=? AND id=?").get("sampaharu","kopi").stock;
result = await call(`/api/owner/orders/${encodeURIComponent(qrisOrderId)}/verify-payment`, {
  origin: originA, token: tokenA, method: "POST", body: { action: "approve" },
});
check(result.status === 200 && result.data.order.paymentStatus === "Lunas", "Owner verifikasi bukti -> lunas");
const stokAfterApprove = db.prepare("SELECT stock FROM ingredients WHERE tenant_id=? AND id=?").get("sampaharu","kopi").stock;
check(stokAfterApprove === stokBeforeApprove - 18, "Stok dipotong setelah verifikasi disetujui");

result = await call(`/api/owner/orders/${encodeURIComponent(qrisOrderId)}/verify-payment`, {
  origin: originA, token: tokenA, method: "POST", body: { action: "approve" },
});
check(result.status === 200, "Verifikasi ulang idempotent");
const stokAfterApprove2 = db.prepare("SELECT stock FROM ingredients WHERE tenant_id=? AND id=?").get("sampaharu","kopi").stock;
check(stokAfterApprove2 === stokAfterApprove, "Stok tidak dipotong dua kali saat verifikasi ulang");

// alur tolak + upload ulang
result = await call("/api/orders", { origin: originA, method: "POST", body: { customer: "QRIS Cust2", phone: "081288887777", payment: "QRIS Manual", note: "", pickup: "Ambil", items: [{ productId: "kopi-susu-gula-aren", qty: 1, options: "Dingin" }] } });
const qrisOrder2 = result.data.order.id;
await call(`/api/orders/${encodeURIComponent(qrisOrder2)}/payment-proof`, { origin: originA, method: "POST", body: { dataBase64: proof, contentType: "image/png", phone: "081288887777" } });
result = await call(`/api/owner/orders/${encodeURIComponent(qrisOrder2)}/verify-payment`, { origin: originA, token: tokenA, method: "POST", body: { action: "reject", reason: "Tidak jelas" } });
check(result.status === 200 && result.data.order.paymentProofStatus === "rejected", "Owner bisa menolak bukti");
result = await call(`/api/orders/${encodeURIComponent(qrisOrder2)}/payment-proof`, { origin: originA, method: "POST", body: { dataBase64: proof, contentType: "image/png", phone: "081288887777" } });
check(result.status === 200 && result.data.order.paymentProofStatus === "pending", "Customer bisa upload ulang setelah ditolak");

// --- Pendaftaran publik -> persetujuan Main Owner ---
result = await call("/api/owner/registration-status", { origin: originA });
check(result.status === 200 && result.data.approvalRequired === true, "reg-status: persetujuan Main Owner wajib");

const applicantPassword = "PasswordApplicant1!";
result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Calon Staff Satu", email: "calon1@sampaharu.test", username: "calon1", password: applicantPassword },
});
check(
  result.status === 201 && result.data.status === "pending" && !result.data.token,
  "register publik menjadi pending tanpa token/session",
);
const requestId1 = db.prepare("SELECT id FROM owner_registration_requests WHERE email=?").get("calon1@sampaharu.test")?.id;
check(Boolean(requestId1), "permintaan pendaftaran tersimpan di database");

result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Duplikat", email: "CALON1@sampaharu.test", username: "calon1", password: applicantPassword },
});
check(result.status === 409, "email/username pending duplikat ditolak");

result = await call("/api/owner/login", {
  origin: originA, method: "POST",
  body: { identifier: "calon1", password: applicantPassword },
});
check(result.status === 403 && /menunggu/i.test(result.data.error || ""), "akun pending tidak bisa login");
result = await call("/api/owner/session", { origin: originA });
check(result.status === 401, "tanpa sesi akun pending tidak bisa membuka dashboard");
result = await call("/api/owner/bootstrap", { origin: originA });
check(result.status === 401, "tanpa sesi akun pending tidak bisa mengambil data dashboard");

result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Calon Staff Dua", email: "calon2@sampaharu.test", username: "calon2", password: applicantPassword },
});
const requestId2 = db.prepare("SELECT id FROM owner_registration_requests WHERE email=?").get("calon2@sampaharu.test")?.id;
check(Boolean(requestId2), "permintaan kedua tersimpan");

result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Calon Staff Tiga", email: "calon3@sampaharu.test", username: "calon3", password: applicantPassword },
});
const requestId3 = db.prepare("SELECT id FROM owner_registration_requests WHERE email=?").get("calon3@sampaharu.test")?.id;
result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Calon Staff Empat", email: "calon4@sampaharu.test", username: "calon4", password: applicantPassword },
});
const requestId4 = db.prepare("SELECT id FROM owner_registration_requests WHERE email=?").get("calon4@sampaharu.test")?.id;
check(Boolean(requestId3 && requestId4), "beberapa permintaan pending dapat diajukan");

result = await call("/api/owner/registration-requests", { origin: originA, token: tokenA });
check(
  result.status === 200 && result.data.requests.some((item) => item.id === requestId1) && result.data.pendingCount === 4,
  "Main Owner melihat seluruh permintaan pendaftaran",
);

result = await call("/api/owner/login", {
  origin: originA, method: "POST",
  body: { identifier: "staff-a@example.test", password: staffPassword },
});
const tokenStaffReview = result.data.token;
check(result.status === 200, "staff masuk kembali untuk uji otorisasi");
result = await call("/api/owner/registration-requests", { origin: originA, token: tokenStaffReview });
check(result.status === 403, "staff tidak bisa melihat permintaan pendaftaran");
result = await call(`/api/owner/registration-requests/${requestId1}/approve`, {
  origin: originA, token: tokenStaffReview, method: "POST", body: { permissions: ["transactions"] },
});
check(result.status === 403, "staff tidak bisa menyetujui pendaftaran");
result = await call(`/api/owner/registration-requests/${requestId1}/reject`, {
  origin: originA, token: tokenStaffReview, method: "POST", body: { note: "tidak boleh" },
});
check(result.status === 403, "staff tidak bisa menolak pendaftaran");
result = await call(`/api/owner/accounts/user-a`, {
  origin: originA, token: tokenStaffReview, method: "PATCH",
  body: { name: "Owner A", email: "owner-a@example.test", permissions: [] },
});
check(result.status === 403, "staff tidak bisa mengubah permission Main Owner");

result = await call(`/api/owner/registration-requests/${requestId1}/approve`, {
  origin: originA, token: tokenA, method: "POST", body: { permissions: ["transactions", "stock"] },
});
check(
  result.status === 200 && result.data.status === "approved" && result.data.account?.email === "calon1@sampaharu.test",
  "Main Owner menyetujui pendaftaran dan akun dibuat",
);
result = await call("/api/owner/login", {
  origin: originA, method: "POST",
  body: { identifier: "calon1", password: applicantPassword },
});
check(
  result.status === 200 &&
    result.data.permissions.length === 2 &&
    result.data.permissions.includes("transactions") &&
    result.data.permissions.includes("stock"),
  "akun yang disetujui login dengan kata sandinya dan izin sesuai persetujuan",
);
const tokenApproved = result.data.token;
result = await call("/api/owner/accounts", { origin: originA, token: tokenApproved });
check(result.status === 403, "akun yang disetujui bukan Main Owner tidak bisa mengelola akun");

result = await call(`/api/owner/registration-requests/${requestId2}/reject`, {
  origin: originA, token: tokenA, method: "POST", body: { note: "Data tidak lengkap" },
});
check(result.status === 200 && result.data.status === "rejected", "Main Owner menolak pendaftaran");
result = await call("/api/owner/login", {
  origin: originA, method: "POST",
  body: { identifier: "calon2", password: applicantPassword },
});
check(result.status === 403 && /ditolak/i.test(result.data.error || ""), "akun yang ditolak tidak bisa login");

// Batas 5 akun aktif ditegakkan server/database, bukan hanya frontend.
for (const [staffName, staffUser] of [["Staff Kapasitas Empat", "kapasitas4"], ["Staff Kapasitas Lima", "kapasitas5"]]) {
  result = await call("/api/owner/accounts", {
    origin: originA, token: tokenA, method: "POST",
    body: { name: staffName, email: `${staffUser}@sampaharu.test`, username: staffUser, password: "PasswordStaff1!", permissions: ["transactions"] },
  });
  check(result.status === 201, `${staffUser} ditambahkan sampai kuota penuh`);
}
result = await call("/api/owner/registration-status", { origin: originA });
check(result.status === 200 && result.data.activeCount === 5 && result.data.slotsLeft === 0, "status menunjukkan 5/5 akun aktif");
result = await call("/api/owner/register", {
  origin: originA, method: "POST",
  body: { name: "Calon Enam", email: "calon6@sampaharu.test", username: "calon6", password: applicantPassword },
});
check(result.status === 409, "pendaftaran ditolak ketika sudah 5 akun aktif");
result = await call(`/api/owner/registration-requests/${requestId3}/approve`, {
  origin: originA, token: tokenA, method: "POST", body: { permissions: ["transactions"] },
});
check(result.status === 409, "persetujuan ditolak ketika sudah 5 akun aktif");
result = await call("/api/owner/accounts", {
  origin: originA, token: tokenA, method: "POST",
  body: { name: "Staff Kapasitas Enam", email: "kapasitas6@sampaharu.test", username: "kapasitas6", password: "PasswordStaff1!", permissions: [] },
});
check(result.status === 409, "penambahan akun langsung ditolak ketika sudah 5 akun aktif");

const staff4Id = db.prepare("SELECT id FROM users WHERE username=?").get("kapasitas4")?.id;
result = await call(`/api/owner/accounts/${staff4Id}`, {
  origin: originA, token: tokenA, method: "PATCH",
  body: { name: "Staff Kapasitas Empat", email: "kapasitas4@sampaharu.test", username: "kapasitas4", status: "disabled", permissions: ["transactions"] },
});
check(result.status === 200, "Main Owner menonaktifkan Staff sehingga slot kembali");
result = await call("/api/owner/registration-status", { origin: originA });
check(result.status === 200 && result.data.activeCount === 4 && result.data.slotsLeft === 1, "slot tersedia kembali setelah akun dinonaktifkan");
result = await call(`/api/owner/registration-requests/${requestId3}/approve`, {
  origin: originA, token: tokenA, method: "POST", body: { permissions: ["products"] },
});
check(result.status === 200, "permintaan pending disetujui setelah slot tersedia");
result = await call(`/api/owner/registration-requests/${requestId4}/approve`, {
  origin: originA, token: tokenA, method: "POST", body: { permissions: ["products"] },
});
check(result.status === 409, "persetujuan berikutnya ditolak agar jumlah akun tidak melebihi 5");
check(
  db.prepare("SELECT COUNT(*) AS n FROM tenant_members WHERE tenant_id=? AND status='active'").get("sampaharu").n === 5,
  "database never menyimpan lebih dari 5 anggota aktif",
);

// R2 bukan prasyarat autentikasi dan manajemen akun.
const envNoR2 = { ...env, ASSETS: undefined };
result = await call("/api/owner/login", {
  origin: originA, env: envNoR2, method: "POST",
  body: { identifier: "owner-a", password: passwordA },
});
check(result.status === 200, "login tetap berfungsi tanpa binding R2");
result = await call("/api/owner/session", { origin: originA, env: envNoR2, token: tokenA });
check(result.status === 200, "sesi Owner tetap berfungsi tanpa R2");
result = await call("/api/owner/accounts", { origin: originA, env: envNoR2, token: tokenA });
check(result.status === 200, "kelola akun tetap berfungsi tanpa R2");
result = await call("/api/owner/bootstrap", { origin: originA, env: envNoR2, token: tokenA });
check(result.status === 200, "dashboard Owner tetap berfungsi tanpa R2");
result = await call("/api/owner/registration-status", { origin: originA, env: envNoR2 });
check(result.status === 200, "status pendaftaran tetap berfungsi tanpa R2");
result = await call("/api/assets", {
  origin: originA, env: envNoR2, token: tokenA, method: "POST",
  body: { key: "tanpa-r2.png", base64: "aGVsbG8=", contentType: "image/png" },
});
check(result.status === 503 && result.data.code === "R2_UNAVAILABLE", "upload gambar tanpa R2 memberi pesan jelas");
result = await call("/api/assets/sampaharu/tenants/sampaharu/products/tanpa-r2.png", { origin: originA, env: envNoR2 });
check(result.status === 503 && result.data.code === "R2_UNAVAILABLE", "baca aset tanpa R2 memberi pesan jelas");
result = await call("/api/owner/payment-settings", {
  origin: originA, env: envNoR2, token: tokenA, method: "PUT",
  body: { qrisImageBase64: "aGVsbG8=", qrisImageContentType: "image/png" },
});
check(result.status === 503 && result.data.code === "R2_UNAVAILABLE", "simpan QRIS tanpa R2 memberi pesan jelas");

result = await call("/api/owner/bootstrap", { origin: originA, token: tokenA });
check(
  result.status === 200 && result.data.products.length >= 6 && result.data.orders.length > 0,
  "data bisnis lama tetap utuh setelah seluruh alur akun",
);

// --- CORS wildcard untuk preview deployment Pages ---
env.CORS_ORIGIN = "https://sampaharu-web.pages.dev,https://*.sampaharu-web.pages.dev,https://sampaharu-web-6p2.pages.dev,https://*.sampaharu-web-6p2.pages.dev";
env.PLATFORM_DOMAIN = "";
result = await call("/api/health", { origin: "https://a1b2c3.sampaharu-web.pages.dev" });
check(
  result.status === 200 &&
    result.headers.get("access-control-allow-origin") === "https://a1b2c3.sampaharu-web.pages.dev",
  "CORS wildcard preview Pages diizinkan",
);
result = await call("/api/health", { origin: "https://522f237f.sampaharu-web-6p2.pages.dev" });
check(
  result.status === 200 &&
    result.headers.get("access-control-allow-origin") === "https://522f237f.sampaharu-web-6p2.pages.dev",
  "CORS latest Pages deployment diizinkan",
);
result = await call("/api/health", { origin: "https://evil.example.com" });
check(!result.headers.get("access-control-allow-origin"), "CORS origin asing ditolak");

console.log(`Pengujian selesai: ${passed.length} pemeriksaan lulus.`);
console.log("Termasuk auth owner, registrasi pending, approval/penolakan Main Owner, batas 5 akun, isolasi tenant, order/bayar idempotent, stok resep, QRIS manual, fallback R2, dan CORS preview Pages.");
