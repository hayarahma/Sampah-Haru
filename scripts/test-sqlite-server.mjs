#!/usr/bin/env node
/**
 * Integration test untuk backend SQLite lokal (server/index.js).
 * - Menggunakan DB SQLite TERPISAH di folder temp (tidak menyentuh server/data/sampaharu.db).
 * - Menjalankan server sebagai proses child dengan env DATA_DIR/DATABASE_FILE/PORT sendiri.
 *
 * Jalankan: node scripts/test-sqlite-server.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(root, 'server', 'index.js');
const nodeBin = process.execPath;

function mkTempDir() {
  const base = process.env.TMPDIR && process.env.TMPDIR.includes('opencode')
    ? process.env.TMPDIR
    : os.tmpdir();
  return fs.mkdtempSync(path.join(base, 'sampaharu-sqlite-test-'));
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForHealth(baseUrl, child, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null) {
      const logs = child._logs ? child._logs() : { out: '', err: '' };
      throw new Error(`Server exited early with code ${child.exitCode}\nSTDOUT:\n${logs.out}\nSTDERR:\n${logs.err}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(150);
  }
  const logs = child._logs ? child._logs() : { out: '', err: '' };
  throw new Error(`Server health check timeout\nSTDOUT:\n${logs.out}\nSTDERR:\n${logs.err}`);
}

function startServer({ dataDir, dbFile, port }) {
  const child = spawn(nodeBin, [serverEntry], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      DATABASE_FILE: dbFile,
      PORT: String(port),
      OWNER_EMAIL: 'owner@sampaharu.test',
      OWNER_PASSWORD: 'owner-test-pass',
      DEMO_MODE: 'false',
      ALLOW_DEMO_OWNER: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => { out += d.toString(); });
  child.stderr.on('data', (d) => { err += d.toString(); });
  child._logs = () => ({ out, err });
  return child;
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  const start = Date.now();
  while (Date.now() - start < 3000) {
    if (child.exitCode !== null) return;
    await sleep(50);
  }
  child.kill('SIGKILL');
}

async function api(baseUrl, pathName, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, ok: res.ok, data };
}

function openDb(dataDir, dbFile) {
  return new DatabaseSync(path.join(dataDir, dbFile));
}

async function main() {
  const dataDir = mkTempDir();
  const dbFile = 'sampaharu-test.db';
  const port = 4100 + Math.floor(Math.random() * 500);
  const baseUrl = `http://127.0.0.1:${port}`;
  let child = startServer({ dataDir, dbFile, port });
  let passed = 0;
  const failures = [];

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`OK  - ${name}`);
    } catch (e) {
      failures.push({ name, error: e });
      console.error(`ERR - ${name}`);
      console.error(e && e.stack ? e.stack : e);
    }
  }

  try {
    await waitForHealth(baseUrl, child);
    console.log(`Server test running at ${baseUrl} (DB terpisah: ${path.join(dataDir, dbFile)})`);

    // 1) Customer register & login
    let customerToken;
    let customer;
    await test('Customer register', async () => {
      const r = await api(baseUrl, '/api/customer/register', {
        method: 'POST',
        body: { name: 'Budi', email: 'budi@example.com', phone: '08123456789', password: 'password123' },
      });
      assert.equal(r.status, 201, `status ${r.status}: ${JSON.stringify(r.data)}`);
      assert.ok(r.data.token);
      assert.equal(r.data.customer.email, 'budi@example.com');
      customerToken = r.data.token;
      customer = r.data.customer;
    });

    await test('Customer login', async () => {
      const r = await api(baseUrl, '/api/customer/login', {
        method: 'POST',
        body: { email: 'budi@example.com', password: 'password123' },
      });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.ok(r.data.token);
      assert.equal(r.data.customer.id, customer.id);
      customerToken = r.data.token; // use fresh session token
    });

    // 2) Session validasi
    await test('Customer session valid', async () => {
      const r = await api(baseUrl, '/api/customer/session', { token: customerToken });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.equal(r.data.customer.email, 'budi@example.com');
    });

    // 3) Logout revokes session
    await test('Customer logout mencabut session', async () => {
      const r = await api(baseUrl, '/api/customer/logout', { method: 'POST', token: customerToken });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      const after = await api(baseUrl, '/api/customer/session', { token: customerToken });
      assert.equal(after.status, 401, `session should be revoked, got ${after.status}`);
    });

    // Login again for order creation
    const login2 = await api(baseUrl, '/api/customer/login', {
      method: 'POST', body: { email: 'budi@example.com', password: 'password123' },
    });
    assert.equal(login2.status, 200);
    const activeToken = login2.data.token;

    // 4) Create transaction + order_items + history
    let orderId;
    let orderTotal;
    await test('Buat transaksi (tersimpan) + order_items + order_status_history', async () => {
      const r = await api(baseUrl, '/api/orders', {
        method: 'POST',
        token: activeToken,
        body: {
          customer: 'Budi',
          phone: '08123456789',
          payment: 'QRIS',
          source: 'Customer Web',
          pickup: 'Ambil di outlet',
          note: 'Less ice',
          items: [{ productId: 'kopi-susu-gula-aren', qty: 2, options: 'Less ice' }],
        },
      });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      assert.ok(r.data.order?.id);
      assert.equal(r.data.order.paymentStatus, 'Menunggu');
      assert.equal(r.data.order.status, 'Menunggu Pembayaran');
      orderId = r.data.order.id;
      orderTotal = r.data.order.total;
      assert.equal(orderTotal, 16000 * 2);

      const db = openDb(dataDir, dbFile);
      try {
        const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId.replace('#',''));
        assert.ok(orderRow, 'order row harus ada');
        assert.equal(orderRow.customer_id, customer.id);
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId.replace('#',''));
        assert.equal(items.length, 1);
        assert.equal(items[0].product_id, 'kopi-susu-gula-aren');
        assert.equal(items[0].qty, 2);
        const history = db.prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC').all(orderId.replace('#',''));
        assert.ok(history.length >= 1, 'harus ada history pembuatan');
        assert.equal(history[0].to_status, 'Menunggu Pembayaran');
      } finally {
        db.close();
      }
    });

    // 5) customer orders list
    await test('Riwayat pesanan customer bisa diakses', async () => {
      const r = await api(baseUrl, '/api/customer/orders', { token: activeToken });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.ok(Array.isArray(r.data.orders));
      assert.ok(r.data.orders.some((o) => o.id === orderId));
    });

    // 6) payment + stock deduction idempotent
    await test('Pembayaran memotong stok dan idempotent', async () => {
      const dbBefore = openDb(dataDir, dbFile);
      let before;
      try {
        before = dbBefore.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu');
      } finally { dbBefore.close(); }
      assert.ok(before, 'ingredient susu harus ada');

      const pay1 = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/pay`, { method: 'POST' });
      assert.equal(pay1.status, 200, JSON.stringify(pay1.data));
      assert.equal(pay1.data.order.paymentStatus, 'Lunas');

      const dbAfter1 = openDb(dataDir, dbFile);
      let after1;
      let movements1;
      let payments1;
      try {
        after1 = dbAfter1.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu');
        movements1 = dbAfter1.prepare("SELECT * FROM stock_movements WHERE source = ? AND id LIKE 'SM-%'").all(orderId);
        payments1 = dbAfter1.prepare('SELECT * FROM payments WHERE order_id = ?').all(orderId.replace('#',''));
      } finally { dbAfter1.close(); }
      // kopi-susu-gula-aren recipe uses susu 150ml per cup, qty 2 => 300
      assert.equal(after1.stock, before.stock - 300);
      assert.ok(movements1.length >= 1);
      assert.equal(payments1.length, 1);

      // idempotent second pay
      const pay2 = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/pay`, { method: 'POST' });
      assert.equal(pay2.status, 200, JSON.stringify(pay2.data));
      const dbAfter2 = openDb(dataDir, dbFile);
      try {
        const after2 = dbAfter2.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu');
        const movements2 = dbAfter2.prepare("SELECT * FROM stock_movements WHERE source = ? AND id LIKE 'SM-%'").all(orderId);
        const payments2 = dbAfter2.prepare('SELECT * FROM payments WHERE order_id = ?').all(orderId.replace('#',''));
        assert.equal(after2.stock, after1.stock, 'stok tidak boleh terpotong dua kali');
        assert.equal(movements2.length, movements1.length, 'movement deduksi tidak boleh duplikat');
        assert.equal(payments2.length, 1, 'payment row tidak boleh duplikat');
      } finally { dbAfter2.close(); }
    });

    // 7) owner status update + history, cancel restock
    await test('Owner ubah status tercatat history; batal setelah bayar mengembalikan stok (idempotent)', async () => {
      const ownerLogin = await api(baseUrl, '/api/owner/login', { method: 'POST', body: { email: 'owner@sampaharu.test', password: 'owner-test-pass' } });
      assert.equal(ownerLogin.status, 200, JSON.stringify(ownerLogin.data));
      const ownerToken = ownerLogin.data.token;

      const statusRes = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', token: ownerToken, body: { status: 'Disiapkan Barista' } });
      // may already be Disiapkan Barista from pay; accept 200 either way
      assert.equal(statusRes.status, 200, JSON.stringify(statusRes.data));

      const db1 = openDb(dataDir, dbFile);
      let stockBeforeCancel;
      try {
        stockBeforeCancel = db1.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu').stock;
      } finally { db1.close(); }

      const cancel = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', token: ownerToken, body: { status: 'Batal' } });
      assert.equal(cancel.status, 200, JSON.stringify(cancel.data));
      assert.equal(cancel.data.order.status, 'Batal');

      const db2 = openDb(dataDir, dbFile);
      try {
        const stockAfterCancel = db2.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu').stock;
        assert.equal(stockAfterCancel, stockBeforeCancel + 300, 'stok harus kembali saat batal setelah dipotong');
        const cancelMovements = db2.prepare("SELECT * FROM stock_movements WHERE source = ? AND id LIKE 'SM-CANCEL-%'").all(orderId);
        assert.ok(cancelMovements.length >= 1);
        const susuCancel = cancelMovements.filter((m) => m.ingredient_id === 'susu');
        assert.equal(susuCancel.length, 1, 'movement cancel untuk susu harus 1');
        const history = db2.prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC').all(orderId.replace('#',''));
        assert.ok(history.some((h) => h.to_status === 'Batal'), 'history harus mencatat Batal');
        assert.ok(history.some((h) => h.to_status === 'Menunggu Pembayaran'), 'history harus mencatat pembuatan');
      } finally { db2.close(); }

      // idempotent cancel/restock
      const cancel2 = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', token: ownerToken, body: { status: 'Batal' } });
      assert.equal(cancel2.status, 200);
      const db3 = openDb(dataDir, dbFile);
      try {
        const stockAfterCancel2 = db3.prepare('SELECT stock FROM ingredients WHERE id = ?').get('susu').stock;
        const cancelMovements2 = db3.prepare("SELECT * FROM stock_movements WHERE source = ? AND id LIKE 'SM-CANCEL-%'").all(orderId);
        assert.equal(stockAfterCancel2, stockBeforeCancel + 300, 'restock batal tidak boleh ganda');
        const susuCancel2 = cancelMovements2.filter((m) => m.ingredient_id === 'susu');
        assert.equal(susuCancel2.length, 1, 'movement cancel untuk susu tidak boleh duplikat');
      } finally { db3.close(); }
    });

    // 8) persistence after restart
    await test('Persistensi data transaksi setelah server restart', async () => {
      await stopServer(child);
      child = startServer({ dataDir, dbFile, port });
      await waitForHealth(baseUrl, child);

      const status = await api(baseUrl, `/api/orders/${encodeURIComponent(orderId)}/status`);
      assert.equal(status.status, 200, JSON.stringify(status.data));
      assert.equal(status.data.order.id, orderId);
      assert.equal(status.data.order.status, 'Batal');
      assert.equal(status.data.order.paymentStatus, 'Lunas');

      const login = await api(baseUrl, '/api/customer/login', { method: 'POST', body: { email: 'budi@example.com', password: 'password123' } });
      assert.equal(login.status, 200);
      const orders = await api(baseUrl, '/api/customer/orders', { token: login.data.token });
      assert.equal(orders.status, 200);
      assert.ok(orders.data.orders.some((o) => o.id === orderId), 'order harus tetap ada setelah restart');

      const db = openDb(dataDir, dbFile);
      try {
        const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId.replace('#',''));
        assert.ok(row);
        assert.equal(Number(row.total), orderTotal);
      } finally { db.close(); }
    });

  } finally {
    await stopServer(child);
    // bersihkan hanya temp dir test yang dibuat script ini
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }

  console.log('---');
  console.log(`Lulus: ${passed}`);
  console.log(`Gagal: ${failures.length}`);
  if (failures.length > 0) {
    for (const f of failures) console.log(` - ${f.name}: ${f.error.message}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
