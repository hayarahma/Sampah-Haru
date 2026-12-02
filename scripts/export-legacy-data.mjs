// Export data SQLite lama Sampaharu menjadi SQL import untuk Cloudflare D1.
// Database sumber DIBACA SAJA. File ini tidak menjalankan import ke D1.
//
// Cara pakai:
//   node scripts/export-legacy-data.mjs
//
// Output default: import/sampaharu-data.sql
//
// Output memakai INSERT OR REPLACE ke tenant_id = 'sampaharu'.
// Artinya: sebelum menjalankan file import ke D1, pastikan tujuan memang kosong
// untuk tenant sampaharu atau Anda sudah menyetujui penimpaan datanya.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath =
  process.argv[2] || path.join(root, "server/data/sampaharu.db");
const outputPath =
  process.argv[3] || path.join(root, "import/sampaharu-data.sql");
const tenantId = "sampaharu";

const db = new DatabaseSync(sourcePath, { readOnly: true });

const tables = [
  { name: "products", columns: ["id", "name", "tag", "description", "price", "category", "available", "visual", "image"] },
  { name: "ingredients", columns: ["id", "name", "unit", "stock", "safety_stock", "rop", "daily_use", "supplier"] },
  { name: "recipes", columns: ["product_id", "ingredient_id", "amount", "unit"] },
  { name: "orders", columns: ["id", "date", "customer", "phone", "channel", "items_label", "items_json", "payment", "total", "payment_status", "order_status", "payment_reference", "whatsapp_link", "note", "created_at", "updated_at", "owner_update"] },
  { name: "stock_movements", columns: ["id", "time", "ingredient_id", "change_amount", "source", "note"] },
  { name: "purchase_orders", columns: ["id", "supplier", "item", "total", "eta", "status", "stock_applied"] },
  { name: "reseller_shipments", columns: ["id", "reseller", "item", "amount", "unit", "shipped_at", "status"] },
  { name: "page_contents", columns: ["page_key", "title", "subtitle", "body"] },
  { name: "flex_settings", columns: ["key", "value"] },
];

function literal(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Nilai number tidak valid ditemukan.");
    return String(value);
  }
  return `'${String(value).replaceAll("'", "''")}'`;
}

function quoteIdentifier(name) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`Nama kolom tidak dikenal: ${name}`);
  }
  return name;
}

const lines = [
  "-- Data lama Sampaharu Coffee untuk Cloudflare D1.",
  "-- Dihasilkan oleh scripts/export-legacy-data.mjs dari database SQLite lokal.",
  "-- Database sumber tidak diubah. File ini belum dijalankan ke D1.",
  "--",
  "-- PERINGATAN: INSERT OR REPLACE akan menimpa baris dengan tenant_id + id yang sama.",
  "-- Jalankan hanya setelah tenant 'sampaharu' dibuat dan Anda menyetujui import.",
  "",
  "PRAGMA defer_foreign_keys = ON;",
  "",
];

const summary = [];

for (const table of tables) {
  const quotedColumns = table.columns.map(quoteIdentifier);
  const rows = db
    .prepare(`SELECT ${quotedColumns.join(", ")} FROM ${table.name}`)
    .all();
  summary.push(`${table.name}=${rows.length}`);

  lines.push(`-- ${table.name}: ${rows.length} baris`);
  if (rows.length === 0) {
    lines.push("");
    continue;
  }

  const insertColumns = ["tenant_id", ...quotedColumns];
  for (const row of rows) {
    const values = [literal(tenantId), ...table.columns.map((column) => literal(row[column]))];
    lines.push(
      `INSERT OR REPLACE INTO ${table.name} (${insertColumns.join(", ")}) VALUES (${values.join(", ")});`,
    );
  }
  lines.push("");
}

lines.push("PRAGMA defer_foreign_keys = OFF;", "");

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, lines.join("\n"), "utf8");
db.close();

console.log(`Export selesai: ${path.relative(root, outputPath)}`);
console.log(summary.join(", "));
