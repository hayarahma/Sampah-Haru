// Cloudflare Worker API untuk Sampaharu Coffee SaaS.
// Seluruh endpoint lama (/api/*) dipertahankan. Semua query bisnis terikat tenant_id.

import {
  createOwnerToken,
  newId,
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
import { getR2Asset, putR2Asset, scopedAssetKey } from "./assets.js";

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
    "SELECT id, email, name, status FROM users WHERE id = ?",
    claims.uid,
  );
  const member = await d1First(
    env.DB,
    "SELECT role, status FROM tenant_members WHERE tenant_id = ? AND user_id = ?",
    tenantId,
    claims.uid,
  );

  if (
    !tenant ||
    tenant.status !== "active" ||
    !user ||
    user.status !== "active" ||
    !member ||
    member.status !== "active"
  ) {
    return null;
  }
  return { claims, session, tenant, user, member };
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
        const object = await getR2Asset(env, tenantId, assetMatch[2]);
        if (!object) return json({ error: "Aset tidak ditemukan." }, 404, cors);
        return new Response(object.body, {
          headers: {
            "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
            "Cache-Control": "public, max-age=31536000, immutable",
            ...cors,
          },
        });
      }

      // 1. Health
      if (path === "/api/health" && method === "GET") {
        return json({
          ok: true,
          database: "D1",
          paymentMode: context.settings.paymentMode,
          demoOwner: false,
        }, 200, cors);
      }

      // 2. Login Owner
      if (path === "/api/owner/login" && method === "POST") {
        const body = await readJson(request);
        const email = String(body.email ?? "").trim();
        const password = String(body.password ?? "");
        if (!email || !password) {
          return json({ error: "Email dan kata sandi wajib diisi." }, 400, cors);
        }
        const secret = String(env.OWNER_SESSION_SECRET || "");
        if (!secret) {
          return json({ error: "Autentikasi belum dikonfigurasi." }, 500, cors);
        }

        const user = await d1First(
          db,
          "SELECT * FROM users WHERE email = ? COLLATE NOCASE",
          email,
        );
        if (!user || user.status !== "active") {
          return json({ error: "Email atau kata sandi Owner tidak valid." }, 401, cors);
        }
        if (!(await verifyPassword(password, user.password_hash))) {
          return json({ error: "Email atau kata sandi Owner tidak valid." }, 401, cors);
        }

        const member = await d1First(
          db,
          "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND status = 'active'",
          tenantId,
          user.id,
        );
        if (!member) {
          return json({ error: "Akun tidak memiliki akses ke tenant ini." }, 403, cors);
        }
        const tenant = await d1First(
          db,
          "SELECT id FROM tenants WHERE id = ? AND status = 'active'",
          tenantId,
        );
        if (!tenant) return json({ error: "Tenant tidak aktif." }, 403, cors);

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
        const token = await createOwnerToken(
          { v: 2, uid: user.id, tid: tenantId, role: member.role, exp, jti },
          secret,
        );
        return json({ token, demo: false }, 200, cors);
      }

      // 3. Sesi Owner + logout pencabutan token
      if (path === "/api/owner/session" && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        return json({ ok: true, demo: false }, 200, cors);
      }
      if (path === "/api/owner/logout" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        await d1Run(
          db,
          "UPDATE owner_sessions SET revoked_at = ? WHERE id = ? AND tenant_id = ? AND revoked_at IS NULL",
          Date.now(),
          auth.claims.jti,
          tenantId,
        );
        return json({ ok: true }, 200, cors);
      }

      // 4 & 5. Bootstrap
      if (path === "/api/bootstrap" && method === "GET") {
        return json(await buildBootstrap(env, context), 200, cors);
      }
      if (path === "/api/owner/bootstrap" && method === "GET") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
        return json(
          await buildBootstrap(env, context, { includeOwnerData: true }),
          200,
          cors,
        );
      }

      // Upload aset R2 untuk tenant aktif.
      if (path === "/api/assets" && method === "POST") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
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
        const id = decodeURIComponent(match[1]);
        const body = await readJson(request);
        const stock = Number(body.stock);
        if (!Number.isFinite(stock) || stock < 0) {
          return json({ error: "Stok harus berupa angka non-negatif." }, 400, cors);
        }
        const existing = await d1First(
          db,
          "SELECT * FROM ingredients WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Bahan tidak ditemukan." }, 404, cors);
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

        const enriched = [];
        for (const line of body.items) {
          const product = await d1First(
            db,
            "SELECT * FROM products WHERE tenant_id = ? AND id = ?",
            tenantId,
            line.productId,
          );
          if (!product || !product.available) {
            return json({ error: `Produk tidak tersedia: ${line.productId}` }, 400, cors);
          }
          const qty = Number(line.qty);
          if (!Number.isInteger(qty) || qty < 1) {
            return json({ error: "Jumlah produk tidak valid." }, 400, cors);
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
        ]
          .filter(Boolean)
          .join(" • ");
        const reference = paymentLabel.toLowerCase().includes("tunai")
          ? `TUNAI-${Date.now()}`
          : `DUMMY-${paymentLabel.replace(/\s+/g, "").toUpperCase()}-${Date.now()}`;
        const order = {
          id: `#${id}`,
          customer: String(body.customer).trim(),
          phone: String(body.phone).trim(),
          payment: paymentLabel,
          items: enriched,
          total,
          status: "Menunggu Pembayaran",
          paymentStatus: "Menunggu",
          note: keterangan,
          channel,
          createdAtMs: Date.now(),
          paymentReference: reference,
        };
        order.whatsappLink = buildWhatsappLink(order, context.settings);

        await d1Run(
          db,
          `INSERT INTO orders
            (tenant_id, id, date, customer, phone, channel, items_label, items_json,
             payment, total, payment_status, order_status, payment_reference,
             whatsapp_link, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          tenantId,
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
        const row = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({ order: toOrder(row, tenantId) }, 201, cors);
      }

      // 12. Konfirmasi pembayaran dummy + potong stok atomik
      match = path.match(/^\/api\/orders\/([^/]+)\/pay$/);
      if (match && method === "POST") {
        const id = rawId(decodeURIComponent(match[1]));
        const existing = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);
        if (existing.payment_status === "Lunas") {
          return json({
            order: toOrder(existing, tenantId),
            movements: [],
            message: "Pembayaran sudah dikonfirmasi sebelumnya.",
          }, 200, cors);
        }

        const statements = await deductionStatements(
          env,
          tenantId,
          id,
          parseItems(existing),
          "Baru saja",
        );
        const updatedOrder = {
          ...toOrder(existing, tenantId),
          paymentStatus: "Lunas",
          status: "Disiapkan Barista",
        };
        updatedOrder.whatsappLink = buildWhatsappLink(updatedOrder, context.settings);
        statements.push({
          sql: `UPDATE orders SET payment_status = 'Lunas', order_status = ?,
                 whatsapp_link = ?, updated_at = ? WHERE tenant_id = ? AND id = ?`,
          params: [
            "Disiapkan Barista",
            updatedOrder.whatsappLink,
            Date.now(),
            tenantId,
            id,
          ],
        });
        await d1Batch(db, statements);
        const row = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        return json({
          order: toOrder(row, tenantId),
          message: "Pembayaran dummy berhasil dikonfirmasi.",
        }, 200, cors);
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
        const id = rawId(decodeURIComponent(match[1]));
        const body = await readJson(request);
        const status = String(body.status ?? "");
        if (!ORDER_STATUSES.includes(status)) {
          return json({ error: "Status pesanan tidak valid." }, 400, cors);
        }
        const existing = await d1First(
          db,
          "SELECT * FROM orders WHERE tenant_id = ? AND id = ?",
          tenantId,
          id,
        );
        if (!existing) return json({ error: "Pesanan tidak ditemukan." }, 404, cors);
        if (existing.order_status === status) {
          return json({
            order: toOrder(existing, tenantId),
            message: "Status pesanan sudah sama.",
          }, 200, cors);
        }
        const ownerUpdate = `Owner mengubah status pesanan menjadi ${status}`;
        await d1Run(
          db,
          `UPDATE orders SET order_status = ?, updated_at = ?, owner_update = ?
            WHERE tenant_id = ? AND id = ?`,
          status,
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
          message: ownerUpdate,
        }, 200, cors);
      }

      // 15. Edit detail transaksi oleh owner
      match = path.match(/^\/api\/orders\/([^/]+)$/);
      if (match && method === "PATCH") {
        const auth = await requireOwner(request, env, tenantId);
        if (!auth) return unauthorized(cors);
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

      // 21. Webhook dummy
      if (path === "/api/payments/webhook" && method === "POST") {
        const token = String(env.WEBHOOK_TOKEN || "");
        if (token && request.headers.get("X-Webhook-Token") !== token) {
          return json({ error: "Webhook token tidak valid." }, 401, cors);
        }
        return json({
          received: true,
          mode: context.settings.paymentMode,
          note: "Webhook dummy diterima. Hubungkan ke Midtrans/Xendit dengan verifikasi signature sebelum produksi.",
        }, 200, cors);
      }

      return json({ error: "Endpoint tidak ditemukan." }, 404, cors);
    } catch (error) {
      console.error("Worker API error:", error);
      return json({ error: "Terjadi kesalahan pada server." }, 500, cors);
    }
  },
};
