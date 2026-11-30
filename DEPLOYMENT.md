# Panduan Deployment Sampaharu Coffee

Status: **persiapan selesai, belum melakukan deployment atau upload ke layanan eksternal.**

## Arsitektur yang disiapkan

```text
Browser / pelanggan
        │
        ▼
Cloudflare Pages  →  React + Vite + TypeScript  →  folder dist/
        │
        │ VITE_API_URL=https://<api-render>/api
        ▼
Render Web Service →  Node.js + Express + SQLite →  disk persisten /data
```

## File konfigurasi yang ditambahkan

| File | Fungsi |
| --- | --- |
| `render.yaml` | Blueprint Render untuk web service Express + persistent disk `/data` |
| `wrangler.toml` | Menentukan output Cloudflare Pages `./dist` |
| `public/_redirects` | Fallback SPA agar `/status`, `/owner/transactions`, dll. tidak 404 saat dibuka langsung |
| `.gitignore` | Mencegah `.env`, database SQLite, `node_modules`, dan `dist` ikut ke Git |
| `.env.example` | Contoh variabel lingkungan tanpa nilai rahasia |

## Perubahan kode yang dilakukan

### Backend `server/index.js`

- Path database bisa diatur lewat `DATA_DIR` dan `DATABASE_FILE`.
- Render akan memakai `/data/sampaharu.db`; lokal tetap memakai `server/data/sampaharu.db`.
- Server listen di `0.0.0.0` agar bisa diakses Render.
- CORS bisa dibatasi lewat `CORS_ORIGIN`.
- Login Owner ditambahkan: `POST /api/owner/login`.
- Token Owner berlaku 12 jam dan diverifikasi di `GET /api/owner/session`.
- Endpoint Owner sekarang dilindungi bearer token.
- `/api/bootstrap` sekarang hanya mengirim data publik: produk, teks halaman, pengaturan tampilan, dan nomor WhatsApp.
- `/api/owner/bootstrap` mengirim data lengkap: transaksi, stok, resep, PO, dan reseller.
- `GET /api/health` menampilkan `demoOwner` untuk menandai mode demo.

### Frontend

- `src/context/AppContext.tsx` menyimpan token Owner di localStorage dan mengirim header `Authorization` ke API.
- `src/pages/OwnerLoginPage.tsx` sekarang benar-benar memanggil API login.
- `src/components/OwnerLayout.tsx` melindungi semua halaman `/owner` dan menyediakan tombol keluar.

## Cara menyimpan kode ke GitHub dengan aman

1. Pastikan berada di folder project:

   ```bash
   cd "/Users/mymac/Documents/Default Project/sampaharu-web"
   ```

2. Inisialisasi Git jika belum ada:

   ```bash
   git init
   ```

3. Cek file yang akan ikut commit:

   ```bash
   git status
   ```

4. Pastikan **tidak ada** `.env`, `server/data/`, `*.db`, `*.db-shm`, atau `*.db-wal` dalam daftar tersebut.

5. Tambahkan dan commit:

   ```bash
   git add .
   git commit -m "Prepare Sampaharu for Render and Cloudflare Pages"
   ```

`.gitignore` sudah disiapkan untuk mencegah file rahasia dan database lokal masuk ke Git.

## Deployment backend di Render

Blueprint `render.yaml` sudah disiapkan.

1. Buat repository GitHub dari folder project ini.
2. Di Render, pilih **New → Blueprint** dan hubungkan repository tersebut.
3. Pilih compute plan **berbayar**. Persistent disk tidak tersedia di plan Free.
4. Saat Render meminta nilai rahasia, isi:
   - `CORS_ORIGIN` → URL Cloudflare Pages, misalnya `https://sampaharu-web.pages.dev`
   - `OWNER_PASSWORD` → kata sandi Owner yang kuat
   - `OWNER_SESSION_SECRET` → bisa memakai nilai yang di-generate Render
   - `WEBHOOK_TOKEN` → token untuk webhook pembayaran
5. Setelah deploy, cek:

   ```text
   https://<api-render>/api/health
   ```

  Respons harus memiliki `"ok": true`.

6. Database tersimpan di:

   ```text
   /data/sampaharu.db
   ```

   File ini berada di persistent disk Render, sehingga tidak hilang saat restart atau deploy ulang.

> Jika tidak memakai Blueprint, buat Web Service manual dengan build command `npm install`, start command `node server/index.js`, health check `/api/health`, NODE_VERSION `22.23.4`, dan disk mount path `/data`.

## Deployment frontend di Cloudflare Pages

1. Hubungkan repository yang sama ke Cloudflare Pages.
2. Isi konfigurasi build:

   | Field | Nilai |
   | --- | --- |
   | Framework preset | React (Vite) |
   | Root directory | `sampaharu-web` jika repo root berada di atasnya; kosongkan jika repo root adalah folder project |
   | Build command | `npm run build` |
   | Build output | `dist` |

3. Tambahkan environment variable saat build:

   ```text
   VITE_API_URL=https://<api-render>/api
   ```

   Prefix `/api` wajib ada karena endpoint backend berada di bawah `/api`.

4. Deploy.

5. Uji halaman langsung:

   ```text
   /status
   /pesanan
   /owner/login
   /owner/transactions
   ```

   `public/_redirects` memastikan halaman-halaman tersebut tetap dibuka oleh React Router.

Alternatif tanpa Git integration:

```bash
npm run build
npx wrangler pages deploy dist --project-name sampaharu-web
```

Environment variable `VITE_API_URL` tetap harus diset sebelum build.

## Login Owner

- Lokal tanpa `OWNER_PASSWORD`: mode demo, kata sandi apa pun diterima.
- Production: `OWNER_PASSWORD` wajib diisi.
- Jika ingin sengaja membuka mode demo di production, set `ALLOW_DEMO_OWNER=true`. Tidak disarankan untuk pelanggan sungguhan.
- Token Owner tersimpan di browser dengan kunci `sampaharu.owner-token.v1`.
- Tombol **Keluar dari Owner** menghapus token dan memuat ulang data publik.

## Keamanan

Sudah dilakukan:

- `.env` dan database lokal tidak ikut ke Git.
- Endpoint tulis Owner memerlukan token.
- Data Owner tidak dikirim lewat `/api/bootstrap` publik.
- CORS bisa dibatasi ke domain Cloudflare Pages.
- Secret disimpan di environment server, bukan di variabel `VITE_*`.

Masih perlu diperhatikan sebelum pelanggan sungguhan:

- Endpoint `GET /api/orders/:id/status` masih dapat diakses jika seseorang mengetahui ID pesanan. Untuk produksi penuh, pertimbangkan token pesanan atau kode unik yang dikirim ke pelanggan.
- Payment gateway masih dummy. Webhook baru memiliki placeholder token.
- Simpan backup `/data/sampaharu.db` secara berkala dari Render Dashboard atau Wrangler/Render shell sesuai kebutuhan.

## Checklist sebelum go-live

- [ ] GitHub repository hanya berisi source code, bukan `.env` atau database.
- [ ] Render berjalan dengan disk `/data`.
- [ ] `/api/health` mengembalikan `ok: true`.
- [ ] `CORS_ORIGIN` sesuai URL Pages production.
- [ ] `OWNER_PASSWORD` dan `OWNER_SESSION_SECRET` sudah diisi.
- [ ] Cloudflare Pages build sukses dengan `VITE_API_URL` produksi.
- [ ] Customer bisa memesan dan status muncul di `/status`.
- [ ] Owner bisa login, melihat transaksi, dan mengubah status.
- [ ] Direct open `/owner/transactions` tidak 404.
