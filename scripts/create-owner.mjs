// Membuat akun Owner/tenant member di Cloudflare D1.
// Kata sandi diminta secara interaktif dan hanya diubah menjadi hash PBKDF2.
// Kata sandi, hash, dan secret TIDAK ditampilkan dan TIDAK disimpan di repo.
//
// Contoh:
//   npx wrangler secret put OWNER_SESSION_SECRET --config wrangler.api.toml
//   node scripts/create-owner.mjs sampaharu owner@sampaharu.co
//   node scripts/create-owner.mjs sampaharu owner@sampaharu.co --local
//   node scripts/create-owner.mjs sampaharu owner@sampaharu.co --reset-password

import crypto from "node:crypto";
import { hashPassword } from "../src/worker/auth.js";
import { promptSecret, promptText } from "./lib/prompt.mjs";
import { executeD1Sql, sqlLiteral } from "./lib/run-wrangler.mjs";

const args = process.argv.slice(2);
const flags = new Set(args.filter((item) => item.startsWith("--")));
const positional = args.filter((item) => !item.startsWith("--"));
const tenantId = positional[0] || "sampaharu";
const email = positional[1] || (await promptText("Email Owner: "));
const local = flags.has("--local");
const resetPassword = flags.has("--reset-password");

if (!tenantId || !email.includes("@")) {
  throw new Error("Tenant dan email Owner wajib valid.");
}

const password = await promptSecret("Kata sandi baru (minimal 12 karakter): ");
if (password.length < 12) {
  throw new Error("Kata sandi minimal 12 karakter.");
}

const userId = `usr-${crypto.randomUUID()}`;
const passwordHash = await hashPassword(password);
const now = Date.now();
const insertUser = resetPassword ? "INSERT OR REPLACE INTO users" : "INSERT INTO users";

const sql = [
  "-- Akun Owner dibuat oleh scripts/create-owner.mjs.",
  "-- File sementara ini dihapus setelah Wrangler selesai.",
  `${insertUser} (id, email, password_hash, name, status, created_at)
   VALUES (${sqlLiteral(userId)}, ${sqlLiteral(email.toLowerCase())},
           ${sqlLiteral(passwordHash)}, 'Owner', 'active', ${now});`,
  `INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role, status, created_at)
   VALUES (${sqlLiteral(tenantId)}, ${sqlLiteral(userId)}, 'owner', 'active', ${now});`,
  `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
   VALUES (${sqlLiteral(`log-${crypto.randomUUID()}`)}, ${sqlLiteral(tenantId)},
           ${sqlLiteral(userId)}, 'owner.created', 'tenant_members', ${now});`,
  "",
].join("\n");

executeD1Sql(sql, { local });
console.log(local ? "Owner dibuat di D1 lokal." : "Owner dibuat di D1 remote.");
