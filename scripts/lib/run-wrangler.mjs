import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function executeD1Sql(sql, { local = false, database = "sampaharu-db" } = {}) {
  const tempFile = path.join(os.tmpdir(), `sampaharu-d1-${crypto.randomUUID()}.sql`);
  fs.writeFileSync(tempFile, sql, { encoding: "utf8", mode: 0o600 });

  try {
    const args = [
      "wrangler",
      "d1",
      "execute",
      database,
      "--config",
      "wrangler.api.toml",
      "--file",
      tempFile,
      local ? "--local" : "--remote",
    ];
    const result = spawnSync("npx", args, {
      cwd: root,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`Wrangler gagal dengan kode ${result.status}.`);
    }
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
}

export function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}
