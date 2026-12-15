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
for (const mig of ["migrations/0002_customer_auth_and_snapshots.sql", "migrations/0003_qris_manual_payment.sql"]) {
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
    env,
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

// --- Fitur akun Owner baru (multi-owner max 5, register-first, change password) ---
db.prepare(
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`,
).run("tenantc", "tenantc", "Kopi C", now);
db.prepare(
  `INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at)
   VALUES (?, ?, ?, 'dummy', 0)`,
).run("tenantc", "Kopi C", "081200000001");
const originC = "https://tenantc.sampaharu.test";

result = await call("/api/owner/registration-status", { origin: originC });
check(result.status === 200 && result.data.canRegister === true, "reg-status: tenant kosong bisa daftar");

result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: "short" },
});
check(result.status === 400, "register-first tolak password pendek");

const passC1 = "PasswordC1!";
result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: passC1 },
});
check(result.status === 201 && result.data.token, "register-first sukses");
const tokenC1 = result.data.token;

result = await call("/api/owner/register-first", {
  origin: originC, method: "POST",
  body: { email: "second@c.test", password: "PasswordC2!" },
});
check(result.status === 409, "register-first ditolak jika sudah ada owner");

result = await call("/api/owner/login", {
  origin: originC, method: "POST",
  body: { email: "first@c.test", password: passC1 },
});
check(result.status === 200 && result.data.token, "login ulang owner pertama berhasil");
tokenC1; // keep first token

result = await call("/api/owner/accounts", { origin: originC, token: tokenC1 });
check(result.status === 200 && result.data.owners.length === 1 && result.data.maxOwners === 5, "accounts list awal 1/5");
const ownerC1Id = result.data.owners[0].id;
check(result.data.owners[0].isCurrent === true, "accounts menandai akun sendiri");

// tambah sampai 5
const extraEmails = ["c2@c.test","c3@c.test","c4@c.test","c5@c.test"];
for (const [i, em] of extraEmails.entries()) {
  result = await call("/api/owner/accounts", {
    origin: originC, token: tokenC1, method: "POST",
    body: { email: em, password: `Password${i+2}!` },
  });
  check(result.status === 201 && result.data.owners.length === i + 2, `tambah owner ${i+2} sukses`);
}
result = await call("/api/owner/accounts", {
  origin: originC, token: tokenC1, method: "POST",
  body: { email: "c6@c.test", password: "Password6!" },
});
check(result.status === 409, "owner ke-6 ditolak (max 5)");

result = await call(`/api/owner/accounts/${encodeURIComponent(ownerC1Id)}`, {
  origin: originC, token: tokenC1, method: "DELETE",
});
check(result.status === 400, "tidak bisa hapus akun sendiri");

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

// hapus owner lain boleh (bukan diri sendiri, bukan terakhir)
result = await call("/api/owner/accounts", { origin: originC, token: tokenC1 });
const other = result.data.owners.find((o) => !o.isCurrent);
result = await call(`/api/owner/accounts/${encodeURIComponent(other.id)}`, {
  origin: originC, token: tokenC1, method: "DELETE",
});
check(result.status === 200 && result.data.owners.length === 4, "hapus owner lain sukses");

// Owner terakhir tidak bisa dihapus: buat tenant baru dgn 1 owner
db.prepare(
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (?, ?, ?, NULL, 'active', 'starter', ?, 0)`,
).run("tenantd", "tenantd", "Kopi D", now);
db.prepare(
  `INSERT INTO tenant_settings (tenant_id, brand_name, whatsapp_number, payment_mode, updated_at)
   VALUES (?, ?, ?, 'dummy', 0)`,
).run("tenantd", "Kopi D", "081200000002");
const originD = "https://tenantd.sampaharu.test";
result = await call("/api/owner/register-first", {
  origin: originD, method: "POST", body: { email: "only@d.test", password: "PasswordD1!" },
});
const tokenD = result.data.token;
result = await call("/api/owner/accounts", { origin: originD, token: tokenD });
const onlyId = result.data.owners[0].id;
result = await call(`/api/owner/accounts/${encodeURIComponent(onlyId)}`, {
  origin: originD, token: tokenD, method: "DELETE",
});
check(result.status === 400, "owner terakhir/tidak bisa hapus diri sendiri ditolak");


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

// --- CORS wildcard untuk preview deployment Pages ---
env.CORS_ORIGIN = "https://sampaharu-web.pages.dev,https://*.sampaharu-web.pages.dev";
env.PLATFORM_DOMAIN = "";
result = await call("/api/health", { origin: "https://a1b2c3.sampaharu-web.pages.dev" });
check(
  result.status === 200 &&
    result.headers.get("access-control-allow-origin") === "https://a1b2c3.sampaharu-web.pages.dev",
  "CORS wildcard preview Pages diizinkan",
);
result = await call("/api/health", { origin: "https://evil.example.com" });
check(!result.headers.get("access-control-allow-origin"), "CORS origin asing ditolak");

console.log(`Pengujian selesai: ${passed.length} pemeriksaan lulus.`);
console.log("Termasuk auth owner, isolasi tenant, order/bayar idempotent, stok resep, dan QRIS manual (upload bukti, verifikasi owner, tolak/upload ulang).");
