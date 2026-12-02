// Membuat tenant coffee shop baru di Cloudflare D1 beserta akun Owner pertamanya.
// Data awal memakai template lama (menu, bahan, resep, teks halaman, pengaturan fleksibel).
// Kata sandi tidak pernah ditulis ke file atau ditampilkan.
//
// Contoh:
//   node scripts/create-tenant.mjs kopi-ayu "Kopi Ayu" owner@kopiayu.co \
//     --domain=kopiayu.example.com --whatsapp=081234567890
//   node scripts/create-tenant.mjs kopi-ayu "Kopi Ayu" owner@kopiayu.co --local

import crypto from "node:crypto";
import {
  flexSettingsSections,
  ingredients,
  pageContentPages,
  products,
  recipes,
} from "../server/seed.js";
import { hashPassword } from "../src/worker/auth.js";
import { promptSecret, promptText } from "./lib/prompt.mjs";
import { executeD1Sql, sqlLiteral } from "./lib/run-wrangler.mjs";

const args = process.argv.slice(2);
const positional = [];
let domain = "";
let whatsapp = "";
let local = false;

for (const arg of args) {
  if (arg.startsWith("--domain=")) domain = arg.slice("--domain=".length).trim().toLowerCase();
  else if (arg.startsWith("--whatsapp=")) whatsapp = arg.slice("--whatsapp=".length).trim();
  else if (arg === "--local") local = true;
  else if (!arg.startsWith("--")) positional.push(arg);
}

const [slugArg, nameArg, emailArg] = positional;
const slug = String(slugArg || "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, "-")
  .replace(/(^-|-$)/g, "");
const name = String(nameArg || "").trim();
const email = String(emailArg || "").trim();

if (!slug || !name || !email.includes("@")) {
  throw new Error("Gunakan: node scripts/create-tenant.mjs <slug> <nama> <email> [opsi]");
}
if (whatsapp && whatsapp.replace(/\D/g, "").length < 8) {
  throw new Error("Nomor WhatsApp tidak valid.");
}
if (!whatsapp) whatsapp = await promptText("Nomor WhatsApp tenant: ");
if (whatsapp.replace(/\D/g, "").length < 8) {
  throw new Error("Nomor WhatsApp tidak valid.");
}

const password = await promptSecret("Kata sandi Owner baru (minimal 12 karakter): ");
if (password.length < 12) throw new Error("Kata sandi minimal 12 karakter.");

const now = Date.now();
const tenantId = slug;
const userId = `usr-${crypto.randomUUID()}`;
const passwordHash = await hashPassword(password);
const sections = flexSettingsSections.map((section) => section.map((field) => [...field]));
sections[0][0][1] = name;

const statements = [
  "-- Tenant baru dibuat oleh scripts/create-tenant.mjs.",
  "-- Kata sandi sudah diubah menjadi hash; file sementara dihapus setelah Wrangler selesai.",
  `INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at, updated_at)
   VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(slug)}, ${sqlLiteral(name)},
           ${domain ? sqlLiteral(domain) : "NULL"}, 'active', 'starter', ${now}, 0);`,
  `INSERT INTO tenant_settings
    (tenant_id, brand_name, logo_url, whatsapp_number, opening_hours, open_status,
     payment_mode, theme_colors, currency, timezone, updated_at)
   VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(name)}, '', ${sqlLiteral(whatsapp)},
           '07.00 - 21.00 WIB', 'Buka', 'dummy', '{}', 'IDR', 'Asia/Jakarta', 0);`,
  `INSERT INTO users (id, email, password_hash, name, status, created_at)
   VALUES (${sqlLiteral(userId)}, ${sqlLiteral(email.toLowerCase())},
           ${sqlLiteral(passwordHash)}, ${sqlLiteral(`Owner ${name}`)}, 'active', ${now});`,
  `INSERT INTO tenant_members (tenant_id, user_id, role, status, created_at)
   VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(userId)}, 'owner', 'active', ${now});`,
];

for (const product of products) {
  statements.push(
    `INSERT INTO products
      (tenant_id, id, name, tag, description, price, category, available, visual, image)
     VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(product.id)}, ${sqlLiteral(product.name)},
             ${sqlLiteral(product.tag)}, ${sqlLiteral(product.description)},
             ${product.price}, ${sqlLiteral(product.category)},
             ${product.available ? 1 : 0}, ${sqlLiteral(product.visual)},
             ${sqlLiteral(product.image ?? "")});`,
  );
}

for (const ingredient of ingredients) {
  statements.push(
    `INSERT INTO ingredients
      (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier)
     VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(ingredient.id)},
             ${sqlLiteral(ingredient.name)}, ${sqlLiteral(ingredient.unit)},
             ${ingredient.stock}, ${ingredient.safety_stock}, ${ingredient.rop},
             ${ingredient.daily_use}, ${sqlLiteral(ingredient.supplier)});`,
  );
}

for (const recipe of recipes) {
  statements.push(
    `INSERT INTO recipes (tenant_id, product_id, ingredient_id, amount, unit)
     VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(recipe.product_id)},
             ${sqlLiteral(recipe.ingredient_id)}, ${recipe.amount}, ${sqlLiteral(recipe.unit)});`,
  );
}

for (const page of pageContentPages) {
  const title = page.key === "/" ? name : page.title;
  statements.push(
    `INSERT INTO page_contents (tenant_id, page_key, title, subtitle, body)
     VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(page.key)}, ${sqlLiteral(title)}, '', '');`,
  );
}

statements.push(
  `INSERT INTO flex_settings (tenant_id, key, value)
   VALUES (${sqlLiteral(tenantId)}, 'sections', ${sqlLiteral(JSON.stringify(sections))});`,
  `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
   VALUES (${sqlLiteral(`log-${crypto.randomUUID()}`)}, ${sqlLiteral(tenantId)},
           ${sqlLiteral(userId)}, 'tenant.created', ${sqlLiteral(tenantId)}, ${now});`,
  "",
);

executeD1Sql(statements.join("\n"), { local });
console.log(local ? "Tenant baru dibuat di D1 lokal." : "Tenant baru dibuat di D1 remote.");
