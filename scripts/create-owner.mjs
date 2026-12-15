// Membuat akun Owner/tenant member di Cloudflare D1.
// Kata sandi diminta secara interaktif dan hanya diubah menjadi hash PBKDF2.
// Kata sandi, hash, dan secret TIDAK ditampilkan dan TIDAK disimpan di repo.
//
// Contoh:
//   npx wrangler secret put OWNER_SESSION_SECRET --config wrangler.api.toml
//   node scripts/create-owner.mjs sampaharu owner@sampaharu.co
//   node scripts/create-owner.mjs sampaharu owner@sampaharu.co --username=owner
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
const usernameFlag = args.find((item) => item.startsWith("--username="));
const username = String(usernameFlag ? usernameFlag.slice("--username=".length) : "").trim().toLowerCase();
const local = flags.has("--local");
const resetPassword = flags.has("--reset-password");

if (!tenantId || !email.includes("@")) {
  throw new Error("Tenant dan email Owner wajib valid.");
}
if (username && !/^[a-z0-9._-]{3,32}$/.test(username)) {
  throw new Error("Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip.");
}

const password = await promptSecret("Kata sandi baru (minimal 12 karakter): ");
if (password.length < 12) {
  throw new Error("Kata sandi minimal 12 karakter.");
}

const userId = `usr-${crypto.randomUUID()}`;
const passwordHash = await hashPassword(password);
const now = Date.now();
const userValues = `${sqlLiteral(userId)}, ${sqlLiteral(email.toLowerCase())},
           ${username ? sqlLiteral(username) : "NULL"},
           ${sqlLiteral(passwordHash)}, 'Owner', 'active', ${now}`;
const insertUser = resetPassword
  ? `INSERT INTO users (id, email, username, password_hash, name, status, created_at)
     VALUES (${userValues})
     ON CONFLICT(email) DO UPDATE SET
       password_hash = excluded.password_hash,
       username = COALESCE(excluded.username, users.username),
       name = excluded.name,
       status = 'active'`
  : `INSERT INTO users (id, email, username, password_hash, name, status, created_at)
     VALUES (${userValues})`;

const sql = [
  "-- Akun Owner dibuat oleh scripts/create-owner.mjs.",
  "-- File sementara ini dihapus setelah Wrangler selesai.",
  `${insertUser};`,
  `INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role, status, created_at, is_main)
   SELECT ${sqlLiteral(tenantId)}, id,
          CASE WHEN EXISTS (
            SELECT 1 FROM tenant_members WHERE tenant_id = ${sqlLiteral(tenantId)} AND status = 'active'
          ) THEN 'staff' ELSE 'owner' END,
          'active', ${now},
          CASE WHEN EXISTS (
            SELECT 1 FROM tenant_members WHERE tenant_id = ${sqlLiteral(tenantId)} AND status = 'active'
          ) THEN 0 ELSE 1 END
   FROM users WHERE email = ${sqlLiteral(email.toLowerCase())} COLLATE NOCASE
     AND (
       SELECT COUNT(*) FROM tenant_members
       WHERE tenant_id = ${sqlLiteral(tenantId)} AND status = 'active'
     ) < 5;`,
  `INSERT INTO audit_logs (id, tenant_id, user_id, action, target, created_at)
   SELECT ${sqlLiteral(`log-${crypto.randomUUID()}`)}, ${sqlLiteral(tenantId)},
          id, 'owner.created', 'tenant_members', ${now}
   FROM users WHERE email = ${sqlLiteral(email.toLowerCase())} COLLATE NOCASE;`,
  "",
].join("\n");

executeD1Sql(sql, { local });
console.log(local ? "Owner dibuat di D1 lokal." : "Owner dibuat di D1 remote.");
