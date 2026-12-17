# Panduan Deployment Sampaharu Coffee SaaS

Arsitektur final:

```text
Browser
  │  https://domain-customer
  ▼
Cloudflare Pages  →  React + Vite (dist/)
  │  VITE_API_URL=https://domain-worker/api
  ▼
Cloudflare Worker →  D1 (tenant_id) + R2 (gambar) + Secrets
```

Backend Express + SQLite lama **tidak dihapus**. File `server/data/sampaharu.db` tetap dipakai sebagai sumber data lama dan dibaca read-only oleh skrip export.

## 1. Pemeriksaan lokal yang sudah dilakukan

- `npm run build` — build frontend tanpa mengubah UI/UX.
- `npm run worker:test` — 201 pemeriksaan terhadap Worker API:
  - 21 endpoint lama;
  - checkout, pembayaran dummy, potong stok otomatis, resep;
  - CRUD produk, stok, PO, reseller, halaman, dan pengaturan;
  - login Owner via email/username, sesi, dan pencabutan token;
  - model akun maksimal 5 (1 Main Owner + 4 Staff), izin Staff, reset password, dan proteksi role;
  - undangan Staff sekali pakai; pendaftaran publik menghasilkan permintaan pending;
  - approval/penolakan hanya Main Owner; akun pending/rejected tidak bisa login;
  - batas 5 akun aktif dan slot yang kembali setelah akun dinonaktifkan;
  - login/sesi/dashboard/akun tetap berjalan tanpa binding R2;
  - autentikasi customer (register, login, sesi, order, logout);
  - isolasi dua tenant;
  - unggah dan baca aset R2.
- `node scripts/export-legacy-data.mjs` — export 9 tabel lama ke `import/sampaharu-data.sql` tanpa menimpa database sumber.
- Migration + seed + import divalidasi di SQLite sementara: 15 tabel, 11 index, `foreign_key_check = 0`.

## 2. File penting

| File | Fungsi |
| --- | --- |
| `migrations/0001_initial_schema.sql` | Schema D1 multi-tenant: 15 tabel, 11 index. |
| `migrations/0002_customer_auth_and_snapshots.sql` | Additive: customer auth, riwayat status order, snapshot HPP/pembayaran. |
| `migrations/0003_qris_manual_payment.sql` | Additive: pengaturan QRIS manual & bukti bayar. |
| `migrations/0004_owner_main_role.sql` | Additive: penanda Main Owner (`tenant_members.is_main`). |
| `migrations/0005_owner_username.sql` | Additive: kolom `users.username` untuk login email/username. |
| `migrations/0006_owner_staff_permissions.sql` | Additive: izin Staff, tabel undangan, dan trigger batas 5 akun aktif. |
| `migrations/0007_owner_registration_requests.sql` | Additive: permintaan pendaftaran publik yang menunggu persetujuan Main Owner. |
| `seed/tenant-sampaharu.sql` | Seed tenant pertama dan `tenant_settings`. Terpisah dari migration. |
| `import/sampaharu-data.sql` | Data lama Sampaharu dengan `tenant_id='sampaharu'` di 9 tabel. |
| `src/worker/index.js` | Worker API dengan 21 endpoint lama + aset R2 + logout. |
| `src/worker/*.js` | Helper D1, auth Web Crypto, mapping respons lama, bootstrap, dan R2. |
| `wrangler.api.toml` | Konfigurasi Worker: binding `DB`, binding `ASSETS`, `migrations_dir`. |
| `wrangler.api.no-r2.toml` | Deploy Worker tanpa R2 saat bucket belum tersedia; auth/akun tetap penuh. |
| `wrangler.toml` | Konfigurasi output Cloudflare Pages. |
| `scripts/create-owner.mjs` | Membuat user Owner dan `tenant_members` tanpa menampilkan kata sandi. |
| `scripts/create-tenant.mjs` | Membuat tenant baru beserta akun Owner dan data awal. |
| `scripts/test-worker.mjs` | Pengujian Worker dengan SQLite in-memory. |

## 3. Tindakan yang perlu Anda lakukan di akun Cloudflare

Semua perintah di bawah dijalankan dari folder project. Jika Wrangler belum terhubung ke akun Anda, jalankan lebih dulu:

```bash
npx wrangler login
```

### 3.1 Buat database D1 dan bucket R2

```bash
npx wrangler d1 create sampaharu-db
npx wrangler r2 bucket create sampaharu-assets
```

Salin `database_id` yang diberikan Cloudflare ke `wrangler.api.toml` pada baris:

```toml
database_id = "<ID_ASLI_DARI_CLOUDFLARE>"
```

Jangan mengisi nilai palsu. Sebelum diisi, jalankan migration dan deployment remote tidak akan benar.

### 3.2 Isi secret

```bash
npx wrangler secret put OWNER_SESSION_SECRET --config wrangler.api.toml
npx wrangler secret put WEBHOOK_TOKEN --config wrangler.api.toml
```

Jangan mengetik secret tersebut ke file `.env`, `wrangler.toml`, atau source code.

### 3.3 Jalankan migration

Lokal:

```bash
npx wrangler d1 migrations apply sampaharu-db --local --config wrangler.api.toml
```

Remote — **wajib backup dan verifikasi dulu** (lihat di bawah):

```bash
# 1) Export D1 produksi ke file SQL
npx wrangler d1 export sampaharu-db --remote --config wrangler.api.toml \
  --output backup/sampaharu-$(date +%Y%m%d-%H%M%S).sql

# 2) Pastikan file backup terbaca dan berisi data inti
head -20 backup/sampaharu-*.sql
grep -c "INSERT INTO" backup/sampaharu-*.sql
grep "INSERT INTO \"\?orders" backup/sampaharu-*.sql | head -3
```

Jangan jalankan migration remote sebelum file backup ada, ukurannya wajar, dan berisi `INSERT` untuk tabel bisnis (orders, products, users, tenant_members). Migration `0002`–`0006` bersifat aditif (tanpa `DROP`/`DELETE` data bisnis), tetapi backup tetap wajib.

```bash
npx wrangler d1 migrations apply sampaharu-db --remote --config wrangler.api.toml
```

### 3.4 Isi tenant pertama dan data lama

```bash
npx wrangler d1 execute sampaharu-db --config wrangler.api.toml \
  --file seed/tenant-sampaharu.sql --remote

npx wrangler d1 execute sampaharu-db --config wrangler.api.toml \
  --file import/sampaharu-data.sql --remote
```

`import/sampaharu-data.sql` memakai `INSERT OR REPLACE`. Jalankan hanya setelah Anda menyetujui penimpaan baris dengan `tenant_id='sampaharu'` di D1. Database SQLite lokal tidak berubah.

### 3.5 Buat akun Main Owner pertama

```bash
node scripts/create-owner.mjs sampaharu owner@sampaharu.co --username=owner
```

Kata sandi diminta secara interaktif, minimal 12 karakter, dan hanya disimpan sebagai hash PBKDF2 di D1. Akun pertama pada tenant otomatis menjadi **Main Owner**; akun berikutnya dibuat sebagai **Staff**. Tambahkan `--local` untuk D1 lokal atau `--reset-password` jika memang ingin mengganti password akun yang sudah ada tanpa menghapus membership/sesi lain.

Setelah login, Main Owner dapat:
- menambah Staff langsung dari menu **Akun Owner**;
- membuat kode undangan sekali pakai;
- membuka **Permintaan Pendaftaran Akun** untuk menyetujui/menolak pendaftar dari `/owner/register`.

Pendaftaran publik (`OWNER_PUBLIC_REGISTRATION=true`) hanya menyimpan permintaan **pending**: tidak ada user aktif, tidak ada session, dan tidak ada akses dashboard sebelum Main Owner menyetujui. Pendaftar memakai kata sandinya sendiri yang disimpan sebagai hash PBKDF2.

### 3.5b Deploy Worker tanpa R2 (blocker R2)

Jika R2 belum diaktifkan / bucket `sampaharu-assets` belum ada, deploy memakai konfigurasi tanpa binding `ASSETS`:

```bash
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npm run worker:deploy:no-r2
```

Login, session, registrasi, approval, manajemen akun, dan dashboard tetap berfungsi. Endpoint yang butuh gambar mengembalikan `503` dengan `code: "R2_UNAVAILABLE"` dan pesan jelas; tidak ada mock penyimpanan. Setelah R2 aktif:

```bash
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npx wrangler r2 bucket create sampaharu-assets
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npm run worker:deploy
```

### 3.6 Deploy Worker

```bash
npm run worker:deploy
```

Cek:

```text
https://<domain-worker>/api/health
```

Respons harus memuat `"ok": true` dan `"database": "D1"`.

### 3.7 Build dan deploy frontend

Sebelum build, set variabel lingkungan build:

```text
VITE_API_URL=https://<domain-worker>/api
CORS_ORIGIN=https://<domain-frontend>
```

Lalu:

```bash
npm run build
npm run pages:deploy
```

Atau hubungkan repository ke Cloudflare Pages dengan build command `npm run build` dan output `dist`.

`VITE_API_URL` wajib berakhir dengan `/api`.

## 4. Multi-tenant

Tenant ditentukan oleh Worker dari:

1. `custom_domain` yang terdaftar di tabel `tenants`;
2. subdomain platform, misalnya `kopi-ayu.sampaharu.app` saat `PLATFORM_DOMAIN="sampaharu.app"`;
3. `DEFAULT_TENANT_ID` sebagai fallback.

`tenant_id` dari body, query, atau header client tidak dipercaya.

Membuat tenant baru:

```bash
node scripts/create-tenant.mjs kopi-ayu "Kopi Ayu" owner@kopiayu.co \
  --domain=kopiayu.example.com --whatsapp=081234567890
```

Script ini membuat tenant, `tenant_settings`, akun Owner, menu, bahan, resep, teks halaman, dan pengaturan fleksibel. Data transaksi tidak disalin dari tenant lain.

## 5. HTTPS dan domain

Cloudflare Pages dan Workers sudah menyediakan HTTPS untuk domain `*.pages.dev` dan `*.workers.dev`. Untuk domain sendiri:

1. Di Cloudflare, tambahkan custom domain ke Pages, misalnya `sampaharu.co` dan/atau `www.sampaharu.co`.
2. Tambahkan custom domain untuk Worker API, misalnya `api.sampaharu.co`.
3. Di **SSL/TLS → Edge Certificates**, aktifkan **Always Use HTTPS**.
4. Gunakan **Full (strict)** untuk SSL mode setelah origin/Worker aktif.
5. Tambahkan domain frontend ke `CORS_ORIGIN` di `wrangler.api.toml`, lalu deploy ulang Worker.
6. Set `VITE_API_URL=https://api.sampaharu.co/api`, build ulang frontend, lalu deploy ulang Pages.
7. Untuk tenant dengan domain sendiri, isi `tenants.custom_domain` melalui `scripts/create-tenant.mjs --domain=...` atau SQL D1.

Tanpa tindakan akun Cloudflare ini, link final belum bisa memakai domain sendiri. Link bawaan Cloudflare tetap HTTPS.

## 6. Catatan keamanan dan fitur

- Token Owner berlaku 12 jam, memiliki `jti` yang sama dengan `owner_sessions.id`, dan dapat dicabut.
- Setiap permintaan sesi memeriksa tanda tangan, masa berlaku, status sesi, tenant, user, dan keanggotaan.
- Maksimal 5 akun aktif per tenant ditegakkan oleh guard SQL dan trigger D1; Main Owner tidak dapat dihapus dan hanya boleh ada satu.
- Izin Staff (transaksi, produk, resep, stok, analisis, restock, laporan, pengaturan, menu, fleksibel) divalidasi di backend, termasuk data yang dikembalikan `/api/owner/bootstrap` dan akses unggah aset.
- Undangan Staff disimpan sebagai hash SHA-256, sekali pakai, dan memiliki masa berlaku.
- Permintaan pendaftaran publik disimpan sebagai hash PBKDF2 yang sama dengan aplikasi, hanya diproses oleh Main Owner, dan tidak pernah mendapat session sebelum persetujuan.
- Semua query bisnis memakai `tenant_id`.
- Gambar lama Sampaharu tetap memakai path `/images/products/...` dari Pages.
- Gambar baru disimpan di R2 dengan kunci `tenants/<tenant_id>/products/...`.
- Pembayaran masih dummy. Webhook belum terhubung ke gateway sungguhan.
- Status Git dan commit mengikuti `git status` terbaru; jangan meng-commit backup, secret, atau kata sandi.

## 7. Akses Cloudflare dan otorisasi pemilik

Resource produksi berada di akun **Hayarahma** (`d3635affa6df29fda34949fb93c11812`). Login Wrangler lokal saat ini menggunakan OAuth Keisya; `wrangler whoami` menampilkan kedua akun, tetapi percobaan `wrangler d1 export --remote` ke akun Hayarahma gagal dengan **Authentication error [10000]** — izin D1 belum diberikan. Jangan menganggap akun Keisya otomatis memiliki akses.

Cara mendapatkan otorisasi tanpa membagikan password:

1. Pemilik akun Hayarahma membuat **API Token** di *Cloudflare Dashboard → My Profile → API Tokens* dengan izin:
   - `D1:Edit` (atau `D1:Read` untuk backup),
   - `Workers Scripts:Edit`,
   - `Pages:Edit`,
   - `Account:Read`, `Zone:Read` bila memakai domain sendiri.
   Token sebaiknya dibatasi hanya untuk akun Hayarahma dan resources `sampaharu-db`, `sampaharu-api`, `sampaharu-web`.
2. Pemilik menyerahkan token melalui kanal rahasia (mis. 1Password) dan developer mengekspornya sebagai variabel lingkungan `CLOUDFLARE_API_TOKEN` — **jangan** menulisnya ke `.env`, `wrangler.toml`, atau chat.
3. Alternatif: pemilik akun menjalankan sendiri perintah deployment di bawah setelah backup terverifikasi.
4. Jika organisasi memakai **super admin**, minta admin menambahkan membership/role yang diperlukan untuk akun Keisya, lalu `wrangler login` ulang.

Prosedur yang bisa dijalankan pemilik akun sendiri (urutan sudah aman):

```bash
# 0) Pastikan akun yang dipakai benar-benar Hayarahma
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npx wrangler whoami

# 1) Backup D1 produksi dan verifikasi isinya (WAJIB sebelum migrasi)
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 \
  npx wrangler d1 export sampaharu-db --remote --config wrangler.api.toml \
  --output backup/sampaharu-prod-$(date +%Y%m%d-%H%M%S).sql -y
head -20 backup/sampaharu-prod-*.sql
grep -c "INSERT INTO" backup/sampaharu-prod-*.sql

# 2) Migrasi 0005/0006 ke production
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 \
  npx wrangler d1 migrations apply sampaharu-db --remote --config wrangler.api.toml

# 3) Secret (nilai tidak pernah ditampilkan)
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 \
  npx wrangler secret put OWNER_SESSION_SECRET --config wrangler.api.toml

# 4) Deploy Worker, lalu build + deploy Pages dengan VITE_API_URL produksi
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npm run worker:deploy
VITE_API_URL=https://sampaharu-api.hayarahma513.workers.dev/api npm run build
CLOUDFLARE_ACCOUNT_ID=d3635affa6df29fda34949fb93c11812 npm run pages:deploy
```

## 8. Checklist go-live

- [ ] `database_id` asli terisi di `wrangler.api.toml`.
- [ ] D1, R2, dan secret sudah dibuat di Cloudflare.
- [ ] Migration, seed, dan import data selesai.
- [ ] Owner pertama bisa login dan otomatis menjadi Main Owner.
- [ ] Main Owner bisa menambah Staff dan membuat undangan; Staff bisa login sesuai izin.
- [ ] Akun keenam ditolak dan halaman Akun Owner menampilkan kapasitas 5/5.
- [ ] Worker sehat di `/api/health`.
- [ ] Frontend di-build dengan `VITE_API_URL` produksi.
- [ ] Custom domain Pages dan Worker aktif.
- [ ] Always Use HTTPS dan SSL Full (strict) aktif.
- [ ] `CORS_ORIGIN` sudah memuat domain produksi.
- [ ] Customer checkout dan owner mengubah status di domain produksi.
