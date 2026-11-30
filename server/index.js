import "dotenv/config";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import cors from "cors";
import express from "express";
import {
  flexSettingsSections,
  ingredients,
  pageContentPages,
  products,
  purchaseOrders,
  recipes,
  resellerShipments,
  stockMovements,
  transactions,
} from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";

// Render menyimpan disk persisten di /data. Lokal tetap memakai server/data.
const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, "data");
const databaseFile = process.env.DATABASE_FILE || "sampaharu.db";
const databasePath = path.join(dataDir, databaseFile);
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(databasePath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tag TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT '',
    available INTEGER NOT NULL DEFAULT 1,
    visual TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS ingredients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    stock REAL NOT NULL DEFAULT 0,
    safety_stock REAL NOT NULL DEFAULT 0,
    rop REAL NOT NULL DEFAULT 0,
    daily_use REAL NOT NULL DEFAULT 0,
    supplier TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS recipes (
    product_id TEXT NOT NULL,
    ingredient_id TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (product_id, ingredient_id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL DEFAULT '',
    customer TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT 'Customer Web',
    items_label TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL DEFAULT '[]',
    payment TEXT NOT NULL DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'Menunggu',
    order_status TEXT NOT NULL DEFAULT 'Diproses',
    payment_reference TEXT NOT NULL DEFAULT '',
    whatsapp_link TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL DEFAULT 0,
    owner_update TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    time TEXT NOT NULL DEFAULT '',
    ingredient_id TEXT NOT NULL,
    change_amount REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    supplier TEXT NOT NULL DEFAULT '',
    item TEXT NOT NULL DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0,
    eta TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Draf',
    stock_applied INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS reseller_shipments (
    id TEXT PRIMARY KEY,
    reseller TEXT NOT NULL DEFAULT '',
    item TEXT NOT NULL DEFAULT '',
    amount INTEGER NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'cup',
    shipped_at TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Dikirim'
  );

  CREATE TABLE IF NOT EXISTS page_contents (
    page_key TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    subtitle TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS flex_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );
`);

// Database lama dibuat sebelum kolom foto ditambahkan.
const productColumns = db.prepare("PRAGMA table_info(products)").all();
if (!productColumns.some((column) => column.name === "image")) {
  db.exec("ALTER TABLE products ADD COLUMN image TEXT NOT NULL DEFAULT ''");
  const setImage = db.prepare("UPDATE products SET image = ? WHERE id = ?");
  for (const item of products) {
    if (item.image) setImage.run(item.image, item.id);
  }
}

// Kolom baru untuk pesanan customer: keterangan dan waktu dibuat (notifikasi transaksi baru).
const orderColumns = db.prepare("PRAGMA table_info(orders)").all();
if (!orderColumns.some((column) => column.name === "note")) {
  db.exec("ALTER TABLE orders ADD COLUMN note TEXT NOT NULL DEFAULT ''");
}
if (!orderColumns.some((column) => column.name === "created_at")) {
  db.exec("ALTER TABLE orders ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0");
}
if (!orderColumns.some((column) => column.name === "updated_at")) {
  db.exec("ALTER TABLE orders ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0");
}
if (!orderColumns.some((column) => column.name === "owner_update")) {
  db.exec("ALTER TABLE orders ADD COLUMN owner_update TEXT NOT NULL DEFAULT ''");
}

const countRows = (table) => db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total;

function seedDatabase() {
  if (countRows("products") === 0) {
    const insert = db.prepare(
      `INSERT INTO products (id, name, tag, description, price, category, available, visual, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    products.forEach((item) =>
      insert.run(
        item.id,
        item.name,
        item.tag,
        item.description,
        item.price,
        item.category,
        item.available ? 1 : 0,
        item.visual,
        item.image ?? "",
      ),
    );
  }

  if (countRows("ingredients") === 0) {
    const insert = db.prepare(
      `INSERT INTO ingredients (id, name, unit, stock, safety_stock, rop, daily_use, supplier)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ingredients.forEach((item) =>
      insert.run(
        item.id,
        item.name,
        item.unit,
        item.stock,
        item.safety_stock,
        item.rop,
        item.daily_use,
        item.supplier,
      ),
    );
  }

  if (countRows("recipes") === 0) {
    const insert = db.prepare(
      `INSERT INTO recipes (product_id, ingredient_id, amount, unit) VALUES (?, ?, ?, ?)`,
    );
    recipes.forEach((item) =>
      insert.run(item.product_id, item.ingredient_id, item.amount, item.unit),
    );
  }

  if (countRows("orders") === 0) {
    const insert = db.prepare(
      `INSERT INTO orders (id, date, customer, phone, channel, items_label, items_json,
        payment, total, payment_status, order_status, payment_reference, whatsapp_link)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    transactions.forEach((item) =>
      insert.run(
        item.id,
        item.date,
        item.customer,
        "",
        item.channel,
        item.items,
        "[]",
        item.payment_method,
        item.total,
        item.payment_status,
        item.order_status,
        "",
        "",
      ),
    );
  }

  if (countRows("stock_movements") === 0) {
    const insert = db.prepare(
      `INSERT INTO stock_movements (id, time, ingredient_id, change_amount, source, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    stockMovements.forEach((item) =>
      insert.run(
        item.id,
        item.time,
        item.ingredient_id,
        item.change,
        item.source,
        item.note,
      ),
    );
  }

  if (countRows("purchase_orders") === 0) {
    const insert = db.prepare(
      `INSERT INTO purchase_orders (id, supplier, item, total, eta, status, stock_applied)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    purchaseOrders.forEach((item) =>
      insert.run(
        item.id,
        item.supplier,
        item.item,
        item.total,
        item.eta,
        item.status,
        item.status === "Diterima" ? 1 : 0,
      ),
    );
  }

  if (countRows("reseller_shipments") === 0) {
    const insert = db.prepare(
      `INSERT INTO reseller_shipments (id, reseller, item, amount, unit, shipped_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    resellerShipments.forEach((item) =>
      insert.run(
        item.id,
        item.reseller,
        item.item,
        item.amount,
        item.unit,
        item.shipped_at,
        item.status,
      ),
    );
  }

  if (countRows("page_contents") === 0) {
    const insert = db.prepare(
      "INSERT INTO page_contents (page_key, title, subtitle, body) VALUES (?, ?, ?, '')",
    );
    pageContentPages.forEach((item) => insert.run(item.key, item.title, ""));
  }

  if (countRows("flex_settings") === 0) {
    db.prepare("INSERT INTO flex_settings (key, value) VALUES ('sections', ?)").run(
      JSON.stringify(flexSettingsSections),
    );
  }
}

seedDatabase();

const whatsappNumber = process.env.VITE_WHATSAPP_NUMBER || "082313743980";
const paymentMode = process.env.PAYMENT_MODE || "dummy";

// Autentikasi Owner. Jika OWNER_PASSWORD kosong, server berjalan dalam mode demo lokal.
// Di production, OWNER_PASSWORD wajib diisi kecuali ALLOW_DEMO_OWNER=true.
const ownerPassword = process.env.OWNER_PASSWORD || "";
const ownerSessionSecret =
  process.env.OWNER_SESSION_SECRET || ownerPassword || "local-dev-only-change-me";
const ownerTokenTtlMs = 12 * 60 * 60 * 1000;

if (isProduction && !ownerPassword && process.env.ALLOW_DEMO_OWNER !== "true") {
  console.error(
    "OWNER_PASSWORD wajib diisi di production. Set juga OWNER_SESSION_SECRET dan CORS_ORIGIN.",
  );
  process.exit(1);
}

function safeTextEqual(a, b) {
  const left = Buffer.from(String(a ?? ""));
  const right = Buffer.from(String(b ?? ""));
  return left.length === right.length && timingSafeEqual(left, right);
}

function signOwnerToken(payload) {
  return createHmac("sha256", ownerSessionSecret).update(payload).digest("base64url");
}

function createOwnerToken() {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: Date.now() + ownerTokenTtlMs, nonce: randomBytes(8).toString("hex") }),
  ).toString("base64url");
  return `${payload}.${signOwnerToken(payload)}`;
}

function isOwnerTokenValid(token) {
  const [payload, signature, ...rest] = String(token ?? "").split(".");
  if (!payload || !signature || rest.length > 0) return false;
  if (!safeTextEqual(signature, signOwnerToken(payload))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed.v === 1 && Number(parsed.exp) > Date.now();
  } catch {
    return false;
  }
}

function requireOwner(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!isOwnerTokenValid(token)) {
    return res.status(401).json({ error: "Sesi Owner tidak valid. Silakan masuk kembali." });
  }
  next();
}

function toProduct(row) {
  return { ...row, available: Boolean(row.available) };
}

function toIngredient(row) {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    stock: row.stock,
    safetyStock: row.safety_stock,
    rop: row.rop,
    dailyUse: row.daily_use,
    supplier: row.supplier,
  };
}

function toTransaction(row) {
  return {
    id: `#${row.id}`,
    date: row.date,
    customer: row.customer,
    phone: row.phone,
    channel: row.channel,
    items: row.items_label,
    itemsJson: parseItems(row),
    payment: row.payment,
    total: row.total,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    paymentReference: row.payment_reference,
    note: row.note ?? "",
    createdAtMs: row.created_at ?? 0,
    updatedAtMs: row.updated_at ?? 0,
    ownerUpdate: row.owner_update ?? "",
  };
}

function parseItems(row) {
  try {
    const parsed = JSON.parse(row.items_json || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function toOrder(row) {
  return {
    id: `#${row.id}`,
    customer: row.customer,
    phone: row.phone,
    payment: row.payment,
    items: parseItems(row),
    total: row.total,
    status: row.order_status,
    paymentStatus: row.payment_status,
    createdAt: row.date,
    createdAtMs: row.created_at ?? 0,
    paymentReference: row.payment_reference,
    whatsappLink: row.whatsapp_link,
    note: row.note ?? "",
    channel: row.channel,
    updatedAtMs: row.updated_at ?? 0,
    ownerUpdate: row.owner_update ?? "",
  };
}

function toMovement(row) {
  return {
    id: row.id,
    time: row.time,
    ingredientId: row.ingredient_id,
    change: row.change_amount,
    source: row.source,
    note: row.note,
  };
}

function toPurchaseOrder(row) {
  return {
    id: `#${row.id}`,
    supplier: row.supplier,
    item: row.item,
    total: row.total,
    eta: row.eta,
    status: row.status,
  };
}

function toResellerShipment(row) {
  return {
    id: `#${row.id}`,
    reseller: row.reseller,
    item: row.item,
    amount: row.amount,
    unit: row.unit,
    shippedAt: row.shipped_at,
    status: row.status,
  };
}

function toPageContent(row) {
  return {
    pageKey: row.page_key,
    title: row.title,
    subtitle: row.subtitle,
    body: row.body,
  };
}

function allRows(table) {
  return db.prepare(`SELECT * FROM ${table}`).all();
}

function buildWhatsappLink(order) {
  const digits = String(whatsappNumber).replace(/\D/g, "");
  const international = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const lines = order.items.map(
    (line) => `- ${line.qty}x ${line.name} (${line.options}) = Rp ${Number(line.subtotal).toLocaleString("id-ID")}`,
  );
  const message = [
    "Halo Sampaharu Coffee, saya ingin mengonfirmasi pesanan website.",
    `ID Pesanan: ${order.id}`,
    `Nama: ${order.customer}`,
    `No. WhatsApp: ${order.phone}`,
    "Pesanan:",
    ...lines,
    `Total: Rp ${Number(order.total).toLocaleString("id-ID")}`,
    `Metode bayar: ${order.payment}`,
    `Status bayar: ${order.paymentStatus}`,
  ].join("\n");
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

function nextOrderId() {
  const rows = db
    .prepare("SELECT id FROM orders WHERE id LIKE 'TRX-%' ORDER BY id DESC")
    .all();
  const last = rows.reduce((max, row) => {
    const value = Number(String(row.id).replace("TRX-", ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 48);
  return `TRX-${String(last + 1).padStart(3, "0")}`;
}

function applyDeductions(orderId, items, timeLabel) {
  const deduction = new Map();
  for (const line of items) {
    const rows = db
      .prepare("SELECT ingredient_id, amount, unit FROM recipes WHERE product_id = ?")
      .all(line.productId);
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

  const updateStock = db.prepare(
    "UPDATE ingredients SET stock = MAX(0, stock - ?) WHERE id = ?",
  );
  const insertMovement = db.prepare(
    `INSERT INTO stock_movements (id, time, ingredient_id, change_amount, source, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );

  const created = [];
  for (const item of deduction.values()) {
    const id = `SM-${orderId.replace("#", "")}-${item.ingredientId}`;
    const exists = db
      .prepare("SELECT id FROM stock_movements WHERE id = ?")
      .get(id);
    if (exists) continue;
    updateStock.run(item.amount, item.ingredientId);
    insertMovement.run(
      id,
      timeLabel,
      item.ingredientId,
      -item.amount,
      orderId,
      "Potong stok setelah pembayaran dummy dikonfirmasi",
    );
    created.push(id);
  }
  return created;
}

function transaction(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const app = express();
const corsOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (isProduction && corsOrigins.length === 0) {
  console.warn("CORS_ORIGIN belum diset; semua origin diizinkan. Isi dengan URL Cloudflare Pages.");
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.length === 0 || corsOrigins.includes("*")) {
        return callback(null, true);
      }
      if (corsOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    database: "SQLite",
    paymentMode,
    demoOwner: !ownerPassword,
  });
});

app.post("/api/owner/login", (req, res) => {
  const { email, password } = req.body ?? {};
  if (!String(email ?? "").trim() || !String(password ?? "").trim()) {
    return res.status(400).json({ error: "Email dan kata sandi wajib diisi." });
  }
  if (ownerPassword && !safeTextEqual(password, ownerPassword)) {
    return res.status(401).json({ error: "Email atau kata sandi Owner tidak valid." });
  }
  res.json({ token: createOwnerToken(), demo: !ownerPassword });
});

app.get("/api/owner/session", requireOwner, (_req, res) => {
  res.json({ ok: true, demo: !ownerPassword });
});

function buildBootstrap({ includeOwnerData = false } = {}) {
  const flexSettings = (() => {
    const row = db.prepare("SELECT value FROM flex_settings WHERE key = 'sections'").get();
    try {
      return row ? JSON.parse(row.value) : flexSettingsSections;
    } catch {
      return flexSettingsSections;
    }
  })();

  const bootstrap = {
    products: allRows("products").map(toProduct),
    pageContents: db
      .prepare("SELECT * FROM page_contents ORDER BY page_key")
      .all()
      .map(toPageContent),
    flexSettings,
    settings: { whatsappNumber, paymentMode },
  };

  // Data customer tidak boleh menerima transaksi, stok, dan data reseller.
  if (!includeOwnerData) return bootstrap;

  const recipesByProduct = new Map();
  for (const row of allRows("recipes")) {
    if (!recipesByProduct.has(row.product_id)) recipesByProduct.set(row.product_id, []);
    recipesByProduct.get(row.product_id).push({
      ingredientId: row.ingredient_id,
      amount: row.amount,
      unit: row.unit,
    });
  }
  const orders = db.prepare("SELECT * FROM orders ORDER BY id DESC").all();

  return {
    ...bootstrap,
    ingredients: allRows("ingredients").map(toIngredient),
    recipes: Array.from(recipesByProduct, ([productId, items]) => ({
      productId,
      items,
    })),
    orders: orders.map(toOrder),
    transactions: orders.map(toTransaction),
    stockMovements: db
      .prepare("SELECT * FROM stock_movements ORDER BY id DESC")
      .all()
      .map(toMovement),
    purchaseOrders: db
      .prepare("SELECT * FROM purchase_orders ORDER BY id DESC")
      .all()
      .map(toPurchaseOrder),
    resellerShipments: db
      .prepare("SELECT * FROM reseller_shipments ORDER BY shipped_at DESC, id DESC")
      .all()
      .map(toResellerShipment),
  };
}

app.get("/api/bootstrap", (_req, res) => {
  res.json(buildBootstrap());
});

app.get("/api/owner/bootstrap", requireOwner, (_req, res) => {
  res.json(buildBootstrap({ includeOwnerData: true }));
});

app.put("/api/products/:id", requireOwner, (req, res) => {
  const { name, tag, description, price, category, available, image } = req.body ?? {};
  const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Produk tidak ditemukan." });

  const next = {
    name: String(name ?? existing.name).trim(),
    tag: String(tag ?? existing.tag),
    description: String(description ?? existing.description),
    price: Number(price ?? existing.price),
    category: String(category ?? existing.category),
    available:
      available === undefined
        ? existing.available
        : available === false || available === 0
          ? 0
          : 1,
    image: String(image ?? existing.image),
  };
  if (!next.name || !Number.isFinite(next.price) || next.price <= 0) {
    return res.status(400).json({ error: "Nama dan harga produk wajib valid." });
  }

  db.prepare(
    `UPDATE products SET name = ?, tag = ?, description = ?, price = ?, category = ?, available = ?, image = ?
     WHERE id = ?`,
  ).run(
    next.name,
    next.tag,
    next.description,
    next.price,
    next.category,
    next.available,
    next.image,
    req.params.id,
  );
  res.json({ product: toProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id)) });
});

app.post("/api/products", requireOwner, (req, res) => {
  const { name, price, image } = req.body ?? {};
  if (!String(name ?? "").trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
    return res.status(400).json({ error: "Nama dan harga produk wajib valid." });
  }
  const slug = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "produk";
  const id = `${slug}-${Date.now().toString(36)}`;
  db.prepare(
    `INSERT INTO products (id, name, tag, description, price, category, available, visual, image)
     VALUES (?, ?, '', '', ?, 'Signature Coffee', 1, '☕', ?)`,
  ).run(id, String(name).trim(), Number(price), String(image ?? ""));
  res.status(201).json({ product: toProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(id)) });
});

app.delete("/api/products/:id", requireOwner, (req, res) => {
  const result = transaction(() => {
    const removed = db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
    db.prepare("DELETE FROM recipes WHERE product_id = ?").run(req.params.id);
    return removed.changes;
  });
  if (!result) return res.status(404).json({ error: "Produk tidak ditemukan." });
  res.json({ ok: true });
});

app.put("/api/ingredients/:id", requireOwner, (req, res) => {
  const stock = Number(req.body?.stock);
  if (!Number.isFinite(stock) || stock < 0) {
    return res.status(400).json({ error: "Stok harus berupa angka non-negatif." });
  }
  const existing = db.prepare("SELECT * FROM ingredients WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Bahan tidak ditemukan." });
  const delta = stock - existing.stock;
  transaction(() => {
    db.prepare("UPDATE ingredients SET stock = ? WHERE id = ?").run(stock, req.params.id);
    if (delta !== 0) {
      db.prepare(
        `INSERT INTO stock_movements (id, time, ingredient_id, change_amount, source, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        `SM-OPNAME-${Date.now()}`,
        "Baru saja",
        req.params.id,
        delta,
        "Opname",
        "Penyesuaian manual dari halaman stok",
      );
    }
  });
  res.json({ ingredient: toIngredient(db.prepare("SELECT * FROM ingredients WHERE id = ?").get(req.params.id)) });
});

app.put("/api/recipes/:productId", requireOwner, (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items)) return res.status(400).json({ error: "Format bahan tidak valid." });
  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(req.params.productId);
  if (!product) return res.status(404).json({ error: "Produk tidak ditemukan." });
  transaction(() => {
    db.prepare("DELETE FROM recipes WHERE product_id = ?").run(req.params.productId);
    const insert = db.prepare(
      "INSERT INTO recipes (product_id, ingredient_id, amount, unit) VALUES (?, ?, ?, ?)",
    );
    for (const item of items) {
      insert.run(
        req.params.productId,
        String(item.ingredientId),
        Number(item.amount) || 0,
        String(item.unit ?? ""),
      );
    }
  });
  res.json({ ok: true });
});

app.post("/api/orders", (req, res) => {
  const { customer, phone, payment, items, note, source, pickup } = req.body ?? {};
  if (!String(customer ?? "").trim() || !String(phone ?? "").trim()) {
    return res.status(400).json({ error: "Nama dan nomor WhatsApp wajib diisi." });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Keranjang masih kosong." });
  }

  const enriched = [];
  for (const line of items) {
    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(line.productId);
    if (!product || !product.available) {
      return res.status(400).json({ error: `Produk tidak tersedia: ${line.productId}` });
    }
    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ error: "Jumlah produk tidak valid." });
    }
    enriched.push({
      productId: product.id,
      name: product.name,
      qty,
      options: String(line.options ?? "Standar"),
      price: product.price,
      subtotal: product.price * qty,
    });
  }

  const id = nextOrderId();
  const total = enriched.reduce((sum, line) => sum + line.subtotal, 0);
  const paymentLabel = String(payment || "QRIS");
  const channel = String(source || "Customer Web").trim() || "Customer Web";
  const pickupLabel = String(pickup || "").trim();
  const customerNote = String(note || "").trim();
  const keterangan = [
    customerNote ? `Catatan: ${customerNote}` : "Tidak ada catatan khusus dari customer.",
    pickupLabel ? `Pengambilan: ${pickupLabel}` : "",
    `Sumber: ${channel}`,
  ]
    .filter(Boolean)
    .join(" • ");
  const reference =
    paymentLabel.toLowerCase().includes("tunai")
      ? `TUNAI-${Date.now()}`
      : `DUMMY-${paymentLabel.replace(/\s+/g, "").toUpperCase()}-${Date.now()}`;
  const order = {
    id: `#${id}`,
    customer: String(customer).trim(),
    phone: String(phone).trim(),
    payment: paymentLabel,
    items: enriched,
    total,
    status: "Menunggu Pembayaran",
    paymentStatus: "Menunggu",
    note: keterangan,
    channel,
    createdAtMs: Date.now(),
  };
  order.whatsappLink = buildWhatsappLink(order);

  db.prepare(
    `INSERT INTO orders (id, date, customer, phone, channel, items_label, items_json,
      payment, total, payment_status, order_status, payment_reference, whatsapp_link,
      note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    "Baru saja",
    order.customer,
    order.phone,
    channel,
    enriched.map((line) => `${line.qty}x ${line.name}`).join(", "),
    JSON.stringify(enriched),
    order.payment,
    order.total,
    order.paymentStatus,
    order.status,
    reference,
    order.whatsappLink,
    keterangan,
    order.createdAtMs,
  );

  res.status(201).json({ order: toOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(id)) });
});

app.post("/api/orders/:id/pay", (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId);
  if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
  if (existing.payment_status === "Lunas") {
    return res.json({
      order: toOrder(existing),
      movements: [],
      message: "Pembayaran sudah dikonfirmasi sebelumnya.",
    });
  }

  const result = transaction(() => {
    applyDeductions(`#${rawId}`, parseItems(existing), "Baru saja");
    db.prepare(
      "UPDATE orders SET payment_status = 'Lunas', order_status = 'Disiapkan Barista' WHERE id = ?",
    ).run(rawId);
    const updated = db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId);
    const order = toOrder(updated);
    order.whatsappLink = buildWhatsappLink(order);
    db.prepare("UPDATE orders SET whatsapp_link = ? WHERE id = ?").run(order.whatsappLink, rawId);
    return order;
  });

  res.json({ order: result, message: "Pembayaran dummy berhasil dikonfirmasi." });
});

const ORDER_STATUSES = [
  "Menunggu Pembayaran",
  "Disiapkan Barista",
  "Diproses",
  "Selesai",
  "Batal",
];
const PAYMENT_STATUSES = ["Menunggu", "Lunas", "Gagal"];

app.get("/api/orders/:id/status", (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId);
  if (!row) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
  res.json({ order: toOrder(row) });
});

app.patch("/api/orders/:id/status", requireOwner, (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const status = String(req.body?.status ?? "");
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: "Status pesanan tidak valid." });
  }
  const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId);
  if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
  if (existing.order_status === status) {
    return res.json({ order: toOrder(existing), message: "Status pesanan sudah sama." });
  }
  const ownerUpdate = `Owner mengubah status pesanan menjadi ${status}`;
  db.prepare(
    "UPDATE orders SET order_status = ?, updated_at = ?, owner_update = ? WHERE id = ?",
  ).run(status, Date.now(), ownerUpdate, rawId);
  res.json({
    order: toOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId)),
    message: ownerUpdate,
  });
});

// Owner dapat mengubah data transaksi. Perubahan dicatat agar customer mendapat notifikasi.
app.patch("/api/orders/:id", requireOwner, (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId);
  if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });

  const next = {
    customer: String(req.body?.customer ?? existing.customer).trim(),
    phone: String(req.body?.phone ?? existing.phone).trim(),
    payment: String(req.body?.payment ?? existing.payment).trim(),
    paymentStatus: String(req.body?.paymentStatus ?? existing.payment_status),
    orderStatus: String(req.body?.orderStatus ?? existing.order_status),
    note: String(req.body?.note ?? existing.note ?? "").trim(),
  };

  if (!next.customer || !next.phone) {
    return res.status(400).json({ error: "Nama dan nomor WhatsApp wajib diisi." });
  }
  if (!next.payment) return res.status(400).json({ error: "Metode pembayaran wajib diisi." });
  if (!PAYMENT_STATUSES.includes(next.paymentStatus)) {
    return res.status(400).json({ error: "Status pembayaran tidak valid." });
  }
  if (!ORDER_STATUSES.includes(next.orderStatus)) {
    return res.status(400).json({ error: "Status pesanan tidak valid." });
  }

  const changes = [];
  if (next.customer !== existing.customer) changes.push(`Nama customer: ${next.customer}`);
  if (next.phone !== existing.phone) changes.push(`WhatsApp: ${next.phone}`);
  if (next.payment !== existing.payment) changes.push(`Pembayaran: ${next.payment}`);
  if (next.paymentStatus !== existing.payment_status)
    changes.push(`Status bayar: ${next.paymentStatus}`);
  if (next.orderStatus !== existing.order_status)
    changes.push(`Status pesanan: ${next.orderStatus}`);
  if (next.note !== (existing.note ?? "")) changes.push("Keterangan diperbarui");

  if (changes.length === 0) {
    return res.json({ order: toOrder(existing), changes: [], message: "Tidak ada perubahan data." });
  }

  const order = {
    ...toOrder(existing),
    customer: next.customer,
    phone: next.phone,
    payment: next.payment,
    paymentStatus: next.paymentStatus,
    status: next.orderStatus,
    note: next.note,
  };
  order.whatsappLink = buildWhatsappLink(order);
  const ownerUpdate = changes.join(" • ");

  transaction(() => {
    db.prepare(
      `UPDATE orders SET customer = ?, phone = ?, payment = ?, payment_status = ?,
        order_status = ?, note = ?, whatsapp_link = ?, updated_at = ?, owner_update = ?
       WHERE id = ?`,
    ).run(
      next.customer,
      next.phone,
      next.payment,
      next.paymentStatus,
      next.orderStatus,
      next.note,
      order.whatsappLink,
      Date.now(),
      ownerUpdate,
      rawId,
    );
  });

  res.json({
    order: toOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(rawId)),
    changes,
    message: `Perubahan tersimpan dan notifikasi customer aktif: ${ownerUpdate}`,
  });
});

const receivedStock = {
  "PO-089": { ingredientId: "gula", amount: 3000, unit: "ml" },
  "PO-088": { ingredientId: "pisang", amount: 3000, unit: "ml" },
  "PO-087": { ingredientId: "susu", amount: 24000, unit: "ml" },
};

app.patch("/api/purchase-orders/:id", requireOwner, (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const status = String(req.body?.status ?? "");
  if (!["Draf", "Dikirim", "Diterima"].includes(status)) {
    return res.status(400).json({ error: "Status PO tidak valid." });
  }
  const existing = db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(rawId);
  if (!existing) return res.status(404).json({ error: "PO tidak ditemukan." });

  transaction(() => {
    db.prepare("UPDATE purchase_orders SET status = ? WHERE id = ?").run(status, rawId);
    if (status === "Diterima" && !existing.stock_applied) {
      const detail = receivedStock[rawId];
      if (detail) {
        db.prepare("UPDATE ingredients SET stock = stock + ? WHERE id = ?").run(
          detail.amount,
          detail.ingredientId,
        );
        db.prepare(
          `INSERT INTO stock_movements (id, time, ingredient_id, change_amount, source, note)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(
          `SM-PO-${rawId}`,
          "Baru saja",
          detail.ingredientId,
          detail.amount,
          `#${rawId}`,
          `Stok diterima dari supplier (${detail.amount} ${detail.unit})`,
        );
      }
      db.prepare("UPDATE purchase_orders SET stock_applied = 1 WHERE id = ?").run(rawId);
    }
  });

  res.json({
    purchaseOrder: toPurchaseOrder(db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(rawId)),
  });
});

function nextResellerShipmentId() {
  const rows = db
    .prepare("SELECT id FROM reseller_shipments WHERE id LIKE 'RS-%' ORDER BY id DESC")
    .all();
  const last = rows.reduce((max, row) => {
    const value = Number(String(row.id).replace("RS-", ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 14);
  return `RS-${String(last + 1).padStart(3, "0")}`;
}

app.post("/api/reseller-shipments", requireOwner, (req, res) => {
  const reseller = String(req.body?.reseller ?? "").trim();
  const item = String(req.body?.item ?? "").trim();
  const amount = Number(req.body?.amount);
  const unit = String(req.body?.unit ?? "cup").trim() || "cup";
  const shippedAt = String(req.body?.shippedAt ?? "").trim();
  const status = String(req.body?.status ?? "Dikirim");

  if (!reseller || !item || !shippedAt) {
    return res.status(400).json({ error: "Reseller, barang, dan tanggal kirim wajib diisi." });
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: "Jumlah barang harus berupa angka positif." });
  }
  if (!["Dikirim", "Diterima"].includes(status)) {
    return res.status(400).json({ error: "Status pengiriman tidak valid." });
  }

  const id = nextResellerShipmentId();
  db.prepare(
    `INSERT INTO reseller_shipments (id, reseller, item, amount, unit, shipped_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id.replace("#", ""), reseller, item, amount, unit, shippedAt, status);
  res.status(201).json({
    shipment: toResellerShipment(
      db.prepare("SELECT * FROM reseller_shipments WHERE id = ?").get(id.replace("#", "")),
    ),
  });
});

app.patch("/api/reseller-shipments/:id", requireOwner, (req, res) => {
  const rawId = String(req.params.id).replace("#", "");
  const status = String(req.body?.status ?? "");
  if (!["Dikirim", "Diterima"].includes(status)) {
    return res.status(400).json({ error: "Status pengiriman tidak valid." });
  }
  const result = db
    .prepare("UPDATE reseller_shipments SET status = ? WHERE id = ?")
    .run(status, rawId);
  if (!result.changes) return res.status(404).json({ error: "Pengiriman tidak ditemukan." });
  res.json({
    shipment: toResellerShipment(
      db.prepare("SELECT * FROM reseller_shipments WHERE id = ?").get(rawId),
    ),
  });
});

app.post("/api/page-contents", requireOwner, (req, res) => {
  const pageKey = String(req.body?.pageKey ?? "").trim();
  const title = String(req.body?.title ?? "").trim();
  const subtitle = String(req.body?.subtitle ?? "").trim();
  const body = String(req.body?.body ?? "").trim();
  if (!pageKey) return res.status(400).json({ error: "Halaman tujuan wajib dipilih." });

  db.prepare(
    `INSERT INTO page_contents (page_key, title, subtitle, body) VALUES (?, ?, ?, ?)
     ON CONFLICT(page_key) DO UPDATE SET title = excluded.title,
       subtitle = excluded.subtitle, body = excluded.body`,
  ).run(pageKey, title, subtitle, body);
  res.json({
    pageContent: toPageContent(
      db.prepare("SELECT * FROM page_contents WHERE page_key = ?").get(pageKey),
    ),
  });
});

app.put("/api/flex-settings", requireOwner, (req, res) => {
  const sections = req.body?.sections;
  if (!Array.isArray(sections)) {
    return res.status(400).json({ error: "Format pengaturan tidak valid." });
  }
  db.prepare(
    `INSERT INTO flex_settings (key, value) VALUES ('sections', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(JSON.stringify(sections));
  res.json({ ok: true, sections });
});

// Tempat menghubungkan gateway sungguhan: verifikasi signature webhook di sini,
// lalu panggil logika konfirmasi pembayaran yang sama dengan /api/orders/:id/pay.
app.post("/api/payments/webhook", (req, res) => {
  const token = process.env.WEBHOOK_TOKEN;
  if (token && req.headers["x-webhook-token"] !== token) {
    return res.status(401).json({ error: "Webhook token tidak valid." });
  }
  res.json({
    received: true,
    mode: paymentMode,
    note: "Webhook dummy diterima. Hubungkan ke Midtrans/Xendit dengan verifikasi signature sebelum produksi.",
  });
});

const distDir = path.join(__dirname, "..", "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*", (_req, res) => res.sendFile(path.join(distDir, "index.html")));
}

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Terjadi kesalahan pada server." });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, "0.0.0.0", () => {
  console.log(`Sampaharu API siap di http://0.0.0.0:${port}/api`);
  console.log(`Database: ${databasePath}`);
  console.log(
    ownerPassword
      ? "Mode Owner: terproteksi kata sandi."
      : "Mode Owner: demo lokal (OWNER_PASSWORD belum diset).",
  );
});
