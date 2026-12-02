# Rancangan Database SaaS Multi-Tenant Sampaharu Coffee untuk Cloudflare D1

Status: **rancangan saja. Belum diimplementasikan.**
Tidak ada file aplikasi yang diubah, tidak ada migrasi yang dijalankan, tidak ada database yang dihapus, dan tidak ada commit/push.

Dokumen ini masih menunggu persetujuan sebelum ada kode yang ditulis.

---

## 1. Prinsip desain

1. **UI/UX tidak berubah.** Seluruh halaman, layout, warna, animasi, dan komponen tetap seperti sekarang.
2. **Fitur tidak dikurangi.** Semua alur customer dan owner tetap ada.
3. **21 endpoint existing tetap dipertahankan** dengan path dan bentuk respons yang sama.
4. **Satu database D1 bersama**, dibedakan oleh `tenant_id` di semua tabel data bisnis.
5. **Semua query wajib terikat tenant.** Tidak ada query lintas tenant kecuali untuk admin platform.
6. **Data Sampaharu sekarang menjadi tenant pertama**, bukan dibuang.
7. Karena migrasi ke D1 belum terjadi, schema multi-tenant dimasukkan **sejak awal**, bukan ditambahkan belakangan.

---

## 2. Kondisi saat ini yang menjadi dasar rancangan

### Tabel existing (9)

| Tabel | Primary key sekarang | Catatan |
|---|---|---|
| `products` | `id` | Id global, mis. `kopi-susu-gula-aren` |
| `ingredients` | `id` | Stok bahan baku |
| `recipes` | `(product_id, ingredient_id)` | Relasi produk-bahan |
| `orders` | `id` | Id global, mis. `TRX-048` |
| `stock_movements` | `id` | Pergerakan stok |
| `purchase_orders` | `id` | Restock |
| `reseller_shipments` | `id` | Pengiriman reseller |
| `page_contents` | `page_key` | Teks per route halaman |
| `flex_settings` | `key` | Pengaturan fleksibel, satu baris `sections` |

Belum ada kolom `tenant_id`, `user_id`, `owner_id`, atau `shop_id`.

### Endpoint existing (21)

| No | Method | Endpoint | Akses sekarang |
|---:|---|---|---|
| 1 | GET | `/api/health` | Publik |
| 2 | POST | `/api/owner/login` | Publik |
| 3 | GET | `/api/owner/session` | Owner |
| 4 | GET | `/api/bootstrap` | Publik |
| 5 | GET | `/api/owner/bootstrap` | Owner |
| 6 | PUT | `/api/products/:id` | Owner |
| 7 | POST | `/api/products` | Owner |
| 8 | DELETE | `/api/products/:id` | Owner |
| 9 | PUT | `/api/ingredients/:id` | Owner |
| 10 | PUT | `/api/recipes/:productId` | Owner |
| 11 | POST | `/api/orders` | Publik |
| 12 | POST | `/api/orders/:id/pay` | Publik |
| 13 | GET | `/api/orders/:id/status` | Publik |
| 14 | PATCH | `/api/orders/:id/status` | Owner |
| 15 | PATCH | `/api/orders/:id` | Owner |
| 16 | PATCH | `/api/purchase-orders/:id` | Owner |
| 17 | POST | `/api/reseller-shipments` | Owner |
| 18 | PATCH | `/api/reseller-shipments/:id` | Owner |
| 19 | POST | `/api/page-contents` | Owner |
| 20 | PUT | `/api/flex-settings` | Owner |
| 21 | POST | `/api/payments/webhook` | Publik/token |

Semua 21 endpoint akan tetap dipakai. Yang berubah hanya cara server menentukan tenant dan memfilter data.

---

## 3. Arsitektur target

```text
Browser
  │  Host: toko-a.sampaharu.app / custom domain
  ▼
Cloudflare Pages  (React + Vite, output dist/)
  │  VITE_API_URL=https://api.sampaharu.app/api
  ▼
Cloudflare Worker (API)
  ├─ resolveTenant()   → tenant dari Host
  ├─ requireOwner()    → verifikasi token
  ├─ requireMember()   → cek keanggotaan tenant
  └─ repo tenant-scoped → semua query pakai tenant_id
       │
       ├── D1  → tenants, users, dan 9 tabel bisnis
       ├── R2  → logo & gambar per tenant
       └── Secrets → kunci tanda tangan token, webhook, dll.
```

---

## 4. Rancangan schema SQL untuk D1

Catatan:
- Dialek SQL D1 = SQLite.
- `INTEGER` untuk waktu memakai milidetik (`Date.now()`), sesuai field `created_at` / `updated_at` yang sudah ada.
- Nama kolom existing **sengaja dipertahankan** agar fungsi `toProduct`, `toOrder`, `toTransaction`, dan lain-lanjut tetap bisa dipakai tanpa mengubah bentuk JSON respons.
- Kolom baru hanya `tenant_id` pada tabel existing.
- D1 selalu menegakkan foreign key constraints. `PRAGMA foreign_keys = ON` tidak diperlukan dan tidak bisa dipakai sebagai sakelar di D1.
- `PRAGMA defer_foreign_keys = ON` hanya dipakai **jika diperlukan** saat import atau migration yang sementara melanggar foreign key. Semua pelanggaran harus selesai sebelum transaksi berakhir, jika tidak transaksi gagal.
- D1 tidak menyediakan `BEGIN` / `COMMIT` / `ROLLBACK` untuk query biasa. Transaksi aplikasi memakai `env.DB.batch()` (lihat bagian 8.4).
- Semua relasi ke `tenants` memakai `ON DELETE RESTRICT`. Tenant dinonaktifkan lewat `tenants.status = 'inactive'`, bukan dengan menghapus baris tenant.

### 4.1 Tabel identitas dan pengaturan tenant

```sql
CREATE TABLE IF NOT EXISTS tenants (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  custom_domain TEXT,
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'suspended', 'inactive')),
  plan          TEXT NOT NULL DEFAULT 'starter',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL DEFAULT 0
);

-- Satu custom domain hanya boleh dipakai satu tenant.
-- COLLATE NOCASE mencegah dua tenant mendaftar domain yang sama dengan huruf berbeda.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_custom_domain
  ON tenants(custom_domain COLLATE NOCASE)
  WHERE custom_domain IS NOT NULL;

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'disabled')),
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tenant_members (
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'staff'
             CHECK (role IN ('owner', 'admin', 'staff')),
  status     TEXT NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'disabled')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_members_user
  ON tenant_members(user_id, status);

CREATE TABLE IF NOT EXISTS tenant_settings (
  tenant_id       TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  brand_name      TEXT NOT NULL DEFAULT '',
  logo_url        TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  opening_hours   TEXT NOT NULL DEFAULT '',
  open_status     TEXT NOT NULL DEFAULT 'Buka',
  payment_mode    TEXT NOT NULL DEFAULT 'dummy',
  theme_colors    TEXT NOT NULL DEFAULT '{}',
  currency        TEXT NOT NULL DEFAULT 'IDR',
  timezone        TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  updated_at      INTEGER NOT NULL DEFAULT 0
);
```

`tenant_settings.theme_colors` berisi JSON warna. Nilai defaultnya adalah warna desain Sampaharu sekarang, sehingga tampilan awal tidak berubah.

### 4.2 Tabel bisnis existing + `tenant_id`

```sql
CREATE TABLE IF NOT EXISTS products (
  tenant_id   TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id          TEXT NOT NULL,
  name        TEXT NOT NULL,
  tag         TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price       INTEGER NOT NULL DEFAULT 0,
  category    TEXT NOT NULL DEFAULT '',
  available   INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  visual      TEXT NOT NULL DEFAULT '',
  image       TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS ingredients (
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id           TEXT NOT NULL,
  name         TEXT NOT NULL,
  unit         TEXT NOT NULL DEFAULT '',
  stock        REAL NOT NULL DEFAULT 0,
  safety_stock REAL NOT NULL DEFAULT 0,
  rop          REAL NOT NULL DEFAULT 0,
  daily_use    REAL NOT NULL DEFAULT 0,
  supplier     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS recipes (
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  product_id   TEXT NOT NULL,
  ingredient_id TEXT NOT NULL,
  amount       REAL NOT NULL DEFAULT 0,
  unit         TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, product_id, ingredient_id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES products(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ingredient_id)
    REFERENCES ingredients(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  tenant_id        TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id               TEXT NOT NULL,
  date             TEXT NOT NULL DEFAULT '',
  customer         TEXT NOT NULL DEFAULT '',
  phone            TEXT NOT NULL DEFAULT '',
  channel          TEXT NOT NULL DEFAULT 'Customer Web',
  items_label      TEXT NOT NULL DEFAULT '',
  items_json       TEXT NOT NULL DEFAULT '[]',
  payment          TEXT NOT NULL DEFAULT '',
  total            INTEGER NOT NULL DEFAULT 0,
  payment_status   TEXT NOT NULL DEFAULT 'Menunggu',
  order_status     TEXT NOT NULL DEFAULT 'Diproses',
  payment_reference TEXT NOT NULL DEFAULT '',
  whatsapp_link    TEXT NOT NULL DEFAULT '',
  note             TEXT NOT NULL DEFAULT '',
  created_at       INTEGER NOT NULL DEFAULT 0,
  updated_at       INTEGER NOT NULL DEFAULT 0,
  owner_update     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id            TEXT NOT NULL,
  time          TEXT NOT NULL DEFAULT '',
  ingredient_id TEXT NOT NULL,
  change_amount REAL NOT NULL DEFAULT 0,
  source        TEXT NOT NULL DEFAULT '',
  note          TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, id),
  -- Riwayat pergerakan stok dipertahankan walaupun bahan dihapus/nonaktif.
  FOREIGN KEY (tenant_id, ingredient_id)
    REFERENCES ingredients(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  tenant_id    TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id           TEXT NOT NULL,
  supplier     TEXT NOT NULL DEFAULT '',
  item         TEXT NOT NULL DEFAULT '',
  total        INTEGER NOT NULL DEFAULT 0,
  eta          TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'Draf',
  stock_applied INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS reseller_shipments (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  id        TEXT NOT NULL,
  reseller  TEXT NOT NULL DEFAULT '',
  item      TEXT NOT NULL DEFAULT '',
  amount    INTEGER NOT NULL DEFAULT 0,
  unit      TEXT NOT NULL DEFAULT 'cup',
  shipped_at TEXT NOT NULL DEFAULT '',
  status    TEXT NOT NULL DEFAULT 'Dikirim',
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS page_contents (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  page_key  TEXT NOT NULL,
  title     TEXT NOT NULL DEFAULT '',
  subtitle  TEXT NOT NULL DEFAULT '',
  body      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, page_key)
);

CREATE TABLE IF NOT EXISTS flex_settings (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, key)
);
```

### 4.3 Index untuk query sehari-hari

```sql
CREATE INDEX IF NOT EXISTS idx_products_tenant_category
  ON products(tenant_id, category, available);

CREATE INDEX IF NOT EXISTS idx_ingredients_tenant_name
  ON ingredients(tenant_id, name);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created
  ON orders(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status
  ON orders(tenant_id, order_status, payment_status);

CREATE INDEX IF NOT EXISTS idx_movements_tenant_time
  ON stock_movements(tenant_id, time DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_tenant_status
  ON purchase_orders(tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_reseller_tenant_date
  ON reseller_shipments(tenant_id, shipped_at DESC);
```

Catatan: index `idx_page_contents_tenant` sengaja tidak dibuat karena primary key `(tenant_id, page_key)` sudah menyediakan index yang sama.

### 4.4 Tabel opsional (belum wajib di tahap ini)

```sql
CREATE TABLE IF NOT EXISTS owner_sessions (
  id         TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_sessions_expiry
  ON owner_sessions(expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id    TEXT,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_time
  ON audit_logs(tenant_id, created_at DESC);
```

`owner_sessions` dipakai jika ingin token bisa dicabut sebelum masa berlakunya habis. `audit_logs` dipakai untuk melacak perubahan Owner.

---

## 5. Relasi antar tabel

```text
tenants (1)
 ├──< tenant_members >─── (1) users
 ├─── (1) tenant_settings
 ├──< products
 ├──< ingredients
 ├──< orders
 ├──< purchase_orders
 ├──< reseller_shipments
 ├──< page_contents
 ├──< flex_settings
 └──< stock_movements

products (tenant_id, id) 1───< recipes >───1 ingredients (tenant_id, id)
orders (tenant_id, id) 1───< stock_movements (lewat kolom source sebagai teks)
```

Penjelasan:

- Satu tenant memiliki banyak produk, bahan, resep, pesanan, dan pengaturan.
- Satu user bisa menjadi anggota banyak tenant lewat `tenant_members`.
- `tenant_members.role` menentukan `owner`, `admin`, atau `staff`.
- `recipes` menghubungkan produk dan bahan **dalam tenant yang sama** (foreign key komposit).
- `stock_movements.source` sengaja tetap teks karena bisa berisi id pesanan atau id PO, dua jenis sumber berbeda.
- Relasi ke `tenants` memakai `ON DELETE RESTRICT`, sehingga tenant tidak bisa terhapus tidak sengaja saat masih punya data. Penonaktifan memakai `tenants.status = 'inactive'`.
- `recipes → products/ingredients` tetap memakai `ON DELETE CASCADE` karena itu data internal dalam satu tenant. `stock_movements → ingredients` memakai `ON DELETE RESTRICT` agar riwayat stok tidak hilang.

---

## 6. Pemetaan data lama ke schema baru

| Tabel lama | Perubahan | Dampak ke frontend |
|---|---|---|
| `products` | Tambah `tenant_id`, PK komposit | Tidak ada, `toProduct` tetap membaca kolom sama |
| `ingredients` | Tambah `tenant_id`, PK komposit | Tidak ada |
| `recipes` | Tambah `tenant_id`, PK komposit | Tidak ada |
| `orders` | Tambah `tenant_id`, PK komposit | Tidak ada, `toOrder` tetap memformat id dengan `#` |
| `stock_movements` | Tambah `tenant_id`, PK komposit | Tidak ada |
| `purchase_orders` | Tambah `tenant_id`, PK komposit | Tidak ada |
| `reseller_shipments` | Tambah `tenant_id`, PK komposit | Tidak ada |
| `page_contents` | Tambah `tenant_id`, PK komposit | Tidak ada, route halaman tetap jadi `page_key` |
| `flex_settings` | Tambah `tenant_id`, PK komposit | Tidak ada, key `sections` tetap dipakai |
| — | Tabel baru `tenants`, `users`, `tenant_members`, `tenant_settings` | Tidak ada, dipakai server saja |

Fungsi `allRows(table)` yang sekarang melakukan `SELECT * FROM <table>` harus diganti dengan repository yang selalu menyertakan `WHERE tenant_id = ?`. Ini bagian dari implementasi nanti, bukan perubahan sekarang.

`toProduct()` sekarang memakai `{ ...row, available: Boolean(row.available) }`. Setelah `tenant_id` ditambahkan, spread itu akan ikut mengirim `tenant_id` ke browser. Saat implementasi nanti, `toProduct()` **harus diubah menjadi mapping eksplisit** dengan hanya field lama (`id`, `name`, `tag`, `description`, `price`, `category`, `available`, `visual`, `image`) agar bentuk JSON respons tetap sama. Mapping lain (`toOrder`, `toIngredient`, `toTransaction`, `toMovement`, `toPurchaseOrder`, `toResellerShipment`, `toPageContent`) sudah eksplisit dan tidak perlu diubah. Kode server **tidak diubah sekarang**.

---

## 7. Rencana migrasi data Sampaharu sebagai tenant pertama

Tahapan ini **hanya rencana**, belum dijalankan.

1. **Simpan source data.**
   - Database lokal `server/data/sampaharu.db` beserta file `.db-wal` dan `.db-shm` dianggap sumber kebenaran.
   - Jangan dihapus atau ditimpa sebelum migrasi selesai dan diverifikasi.

2. **Buat database D1** dan jalankan file schema di bagian 4.

3. **Buat tenant pertama:**

   ```sql
   INSERT INTO tenants (id, slug, name, custom_domain, status, plan, created_at)
   VALUES (
     'sampaharu',
     'sampaharu',
     'Sampaharu Coffee',
     NULL,
     'active',
     'starter',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000
   );
   ```

4. **Isi `tenant_settings`** dengan nilai yang sekarang dipakai aplikasi:
   - Nama brand: Sampaharu Coffee
   - Nama outlet: Cabang Utama
   - Nomor WhatsApp: nilai yang sekarang ada di konfigurasi server
   - Payment mode: `dummy`
   - Jam operasional, status buka/tutup, metode bayar, promo, biaya kemasan, dan biaya layanan dari `flex_settings`
   - Warna tema diisi dengan warna desain existing agar tampilan identik

   Nilai rahasia tidak ditulis ke dalam file SQL.

   `tenant_settings` ditetapkan sebagai **sumber utama branding**. Nilai `flex_settings.sections` lama dipakai sebagai bahan awal saat migrasi, tetapi setelah itu hanya dibaca sebagai bentuk respons. Saat `/api/bootstrap` dirakit nanti, nilai dari `tenant_settings` di-mapping kembali ke struktur `flexSettings.sections` yang lama, sehingga JSON yang diterima frontend tidak berubah walaupun UI tidak disentuh.

5. **Buat user Owner pertama dan keanggotaannya.**
   - Email dan password hash dibuat saat implementasi lewat perintah aman, bukan disimpan di rancangan ini.
   - `tenant_members` diisi dengan role `owner` untuk tenant `sampaharu`.

6. **Export data lama** dari SQLite lokal, lalu ubah setiap `INSERT` agar menyertakan `tenant_id = 'sampaharu'`.
   - Id produk, bahan, resep, pesanan, PO, dan reseller **dipertahankan** agar tidak merusak tautan dan riwayat.
   - Nomor pesanan tetap `TRX-048`, `TRX-049`, dan seterusnya. Fungsi `nextOrderId()` nanti diubah agar mencari nomor terakhir **per tenant**.

7. **Seed tenant baru.** Data `server/seed.js` dan `flexSettingsSections` dijadikan template.
   - Tenant baru mendapat salinan menu, resep, stok awal, dan teks halaman.
   - Setelah itu pemilik tenant bebas mengubah harga, menu, resep, dan stok lewat halaman Owner yang sudah ada.

8. **Verifikasi setelah migrasi:**
   - Jumlah baris per tabel untuk `tenant_id = 'sampaharu'` sama dengan data lokal.
   - Customer bisa memesan dan status muncul di `/status`.
   - Owner bisa login, melihat transaksi, dan mengubah status.
   - Semua 21 endpoint masih merespons dengan bentuk JSON yang sama.

---

## 8. Strategi keamanan data antar tenant

### 8.1 Penentuan tenant

- Tenant ditentukan dari `Host` request, misalnya `kopiayu.sampaharu.app` atau `custom_domain` yang terdaftar.
- Host tidak dikenal → tolak, **jangan** jatuh ke tenant default.
- `tenant_id` tidak boleh diterima dari body, query string, atau header yang dikirim client.

### 8.2 Autentikasi

- Password disimpan sebagai hash dengan salt, bukan teks biasa.
- Token Owner ditandatangani dan memuat klaim:
  - `v` versi token
  - `uid` id user
  - `tid` tenant aktif
  - `role` dari `tenant_members`
  - `exp` masa berlaku
  - `jti` id sesi untuk pencabutan
- Verifikasi token memakai Web Crypto API, bukan `node:crypto`.
- **Nilai `jti` harus sama persis dengan `owner_sessions.id`.** Baris sesi dibuat saat login, lalu `jti` disalin ke token.
- Setiap pemeriksaan sesi (`requireOwner` / `/api/owner/session`) wajib memvalidasi:
  1. tanda tangan token masih cocok,
  2. `exp` masih lebih besar dari waktu sekarang,
  3. baris `owner_sessions` dengan `id = jti` ada,
  4. `revoked_at` bernilai `NULL` (token belum dicabut),
  5. tenant dan user pada token masih aktif serta keanggotaannya masih berlaku di `tenant_members`.
- Logout atau pencabutan sesi mengisi `revoked_at`; token lama langsung ditolak walaupun belum kedaluwarsa.

### 8.3 Otorisasi

Urutan middleware yang disarankan:

```text
resolveTenant → requireOwner → requireMember(tenantId) → handler
```

- `requireMember` memastikan user tersebut benar-terdaftar di tenant itu dan statusnya aktif.
- Owner toko A tidak bisa membaca atau mengubah data toko B walaupun mengetahui id-nya.

### 8.4 Akses data

- Semua `SELECT`, `UPDATE`, `DELETE`, dan `INSERT` bisnis menyertakan `tenant_id`.
- `UPDATE` / `DELETE` yang menghasilkan 0 baris dikembalikan sebagai `404`, bukan `200`.
- Disediakan satu helper/repository tenant-scoped supaya developer tidak lupa menulis filter.
- Dilarang memakai query tanpa filter seperti `SELECT * FROM orders`.
- Fungsi `transaction()` lama yang memakai `BEGIN` / `COMMIT` / `ROLLBACK` diganti dengan `env.DB.batch([...])`. Semua statement dalam satu batch bersifat atomik: jika salah satu gagal, tidak ada yang tersimpan. Ini dipakai terutama pada `/api/orders/:id/pay` untuk memotong stok dan mengubah status pembayaran sekaligus.
- Jika sebuah migration/import perlu menunda pengecekan foreign key, gunakan `PRAGMA defer_foreign_keys = ON` di awal transaksi tersebut, bukan `PRAGMA foreign_keys = OFF`.

### 8.5 Endpoint publik

- `/api/bootstrap` hanya mengembalikan produk, teks halaman, pengaturan tampilan, dan nomor WhatsApp **milik tenant yang bersangkutan**.
- `/api/orders/:id/status` sebaiknya memakai id yang sulit ditebak atau token pesanan, tetap dengan bentuk respons yang sama.
- `/api/payments/webhook` memverifikasi token/signature, lalu menentukan tenant dari referensi pesanan.

### 8.6 Penyimpanan aset

- Logo dan gambar produk disimpan di R2 dengan pola:

  ```text
  tenants/{tenant_id}/logo/...
  tenants/{tenant_id}/products/...
  ```

- Tenant tidak bisa menebak path tenant lain karena akses melalui URL bertanda tangan atau Worker.

### 8.7 Lingkungan dan rahasia

- Kunci tanda tangan token, token webhook, dan kredensial gateway disimpan sebagai Cloudflare secrets.
- Tidak ada rahasia di variabel `VITE_*`, karena variabel itu masuk ke bundle browser.
- CORS dibatasi ke domain platform dan domain tenant yang terdaftar, bukan wildcard di production.
- Pembatasan laju request dan audit log disiapkan untuk mencegah penyalahgunaan.

---

## 9. Cara mempertahankan UI/UX dan fitur

File yang **tidak diubah**:

- `src/styles.css`
- `src/pages/**`
- `src/components/**`
- `src/data/sampleData.ts`
- Seluruh alur keranjang, checkout, pembayaran dummy, polling status, notifikasi WhatsApp, dan menu Owner

Penyesuaian minimum yang akan dilakukan saat implementasi nanti:

1. `AppContext` mengirim konteks tenant lewat domain; URL API tetap mengandung `/api`.
2. Nilai brand, WhatsApp, jam buka, dan warna diambil dari `tenant_settings`.
3. Jika `theme_colors` kosong, dipakai warna Sampaharu sekarang sehingga tampilan tidak berubah.
4. Gambar tenant pertama tetap memakai path existing `/images/products/...`; tenant lain memakai R2.

`tenant_settings` adalah sumber utama untuk nama brand, nama outlet, nomor WhatsApp, jam buka, status buka/tutup, metode bayar, promo, biaya kemasan, dan biaya layanan. Nilai lama di `flex_settings.sections` hanya dipakai sebagai data awal saat migrasi dan sebagai **bentuk keluaran**. Pada `/api/bootstrap` dan `/api/owner/bootstrap`, server membaca `tenant_settings`, lalu menyusunnya kembali menjadi `flexSettings.sections` dengan struktur array yang sama seperti sekarang. Dengan demikian frontend menerima JSON berbentuk lama tanpa perlu mengubah satu pun komponen UI.

Aturan prioritasnya:

- Jika `tenant_settings` sudah diisi → pakai nilai dari situ.
- Jika belum diisi → pakai nilai default Sampaharu hasil mapping dari `flex_settings.sections`.
- Frontend tidak pernah membaca `tenant_settings` secara langsung.

Hasilnya: aplikasi terlihat sama persis seperti sekarang untuk Sampaharu, tetapi setiap coffee shop baru mendapat data dan pengaturannya sendiri.

---

## 10. Rencana implementasi setelah disetujui

| Fase | Isi | Risiko |
|---|---|---|
| A | Finalisasi schema dan migration SQL | Rendah |
| B | Buat D1, jalankan schema, isi tenant pertama | Sedang, perlu backup |
| C | Migrasi data SQLite lama ke tenant `sampaharu` | Sedang, perlu verifikasi jumlah baris |
| D | Tulis ulang backend ke Worker + repository tenant-scoped | Sedang |
| E | Ganti auth global menjadi user + `tenant_members` | Sedang |
| F | Uji dua tenant berbeda, lalu deploy | Rendah setelah F |

### 10.1 Rencana scaling database

Schema awal memakai **satu database D1 bersama** untuk semua tenant. Ini paling sederhana untuk fase awal. Jika jumlah tenant dan volume transaksi meningkat, rencanakan:

1. Pantau kuota D1 dan pola query berdasarkan `tenant_id`.
2. Optimasi index dan batasi query yang memindai banyak baris.
3. Pindahkan tenant besar ke database D1 terpisah (**sharding**) berdasarkan `tenant_id`.
4. Simpan peta `tenant_id → database` di konfigurasi platform, lalu Worker memilih binding DB yang tepat.
5. Lakukan sharding bertahap, tenant kecil tetap di database bersama.

Belum perlu dilakukan sekarang; ini hanya arah pengembangan.

### 10.2 Contoh konfigurasi Wrangler

Konfigurasi ini dipakai saat fase implementasi. `database_id` sengaja dibiarkan sebagai placeholder dan akan diisi setelah database D1 dibuat.

```toml
name = "sampaharu-api"
main = "src/worker/index.ts"
compatibility_date = "2026-11-30"

[[d1_databases]]
binding = "DB"
database_name = "sampaharu-db"
database_id = "<ISI_DENGAN_ID_DATABASE_D1>"
migrations_dir = "migrations"

[[r2_buckets]]
binding = "ASSETS"
bucket_name = "sampaharu-assets"
```

Migration SQL disimpan di folder `migrations/` dan dijalankan dengan Wrangler saat fase implementasi. Belum ada migration yang dibuat atau dijalankan sekarang.

Checklist penerimaan:

- [ ] 21 endpoint existing tetap merespons seperti sebelumnya.
- [ ] `toProduct()` memakai mapping eksplisit, tidak mengirim `tenant_id` ke frontend.
- [ ] Respons `flexSettings.sections` tetap berbentuk sama, sumber nilainya dari `tenant_settings`.
- [ ] Customer Sampaharu bisa memesan dan melihat status.
- [ ] Owner Sampaharu bisa login dan mengubah transaksi.
- [ ] Data tenant A tidak muncul di tenant B.
- [ ] Token dengan `jti` tercabut langsung ditolak.
- [ ] Pembayaran dan potong stok berada dalam satu `env.DB.batch()`.
- [ ] Desain dan layout tidak berubah.
- [ ] Tidak ada rahasia yang masuk ke repo atau bundle frontend.

---

## 11. Status dokumen ini

- Dibuat sebagai laporan rancangan.
- Sudah diperbarui sesuai temuan T1–T11 dari pemeriksaan finalisasi.
- Hanya dokumen ini yang diubah; kode aplikasi dan database lama tidak disentuh.
- Belum ada kode aplikasi yang diubah.
- Belum ada migrasi atau D1 yang dibuat.
- Belum ada commit atau push.
- Menunggu persetujuan untuk masuk ke fase implementasi.
