# Sampaharu Coffee — Web Frontend

Prototype frontend Sampaharu Coffee berbasis **React + Vite + TypeScript**, dibuat dari desain Pen.dev yang sudah ada.

## Menjalankan di MacBook

Prasyarat: Node.js LTS dan npm sudah terpasang. Cek dengan:

```bash
node -v
npm -v
```

Jika belum ada, unduh installer LTS dari <https://nodejs.org/>.

Lalu jalankan:

```bash
cd "/Users/mymac/Documents/Default Project/sampaharu-web"
npm install
npm run dev
```

Buka di browser:

```text
http://localhost:5173
```

## Login Owner (autentikasi nyata)

Login Owner memakai **Cloudflare Worker + D1** (bukan data hardcode):

- Akun tersimpan di tabel `users`, kata sandi di-hash PBKDF2.
- Login bisa memakai **email atau username**.
- Sesi berupa token HMAC yang dicatat di `owner_sessions`; logout mencabut sesi di server.
- **Pendaftaran publik Owner dimatikan** (`OWNER_PUBLIC_REGISTRATION=false`). Akun Owner dibuat oleh Main Owner lewat menu **Akun Owner**, atau untuk akun pertama lewat CLI admin.

Menjalankan backend Worker secara lokal:

```bash
# 1) Terapkan migrasi ke D1 lokal
npx wrangler d1 migrations apply sampaharu-db --local --config wrangler.api.toml

# 2) Buat akun Owner pertama (password diminta interaktif, tidak ditampilkan)
node scripts/create-owner.mjs sampaharu owner@sampaharu.co --username=owner --local

# 3) Jalankan Worker lokal (default http://127.0.0.1:8787)
npx wrangler dev --config wrangler.api.toml --local

# 4) Di terminal lain, jalankan frontend dengan API Worker
VITE_API_URL=http://127.0.0.1:8787/api npm run dev
```

> `npm run server` (Express + SQLite) adalah backend lama untuk demo lokal dan **bukan** autentikasi produksi. Untuk menguji login/register/session yang sebenarnya, gunakan Worker di atas.

## Script tersedia

```bash
npm run dev      # menjalankan server pengembangan
npm run build    # cek TypeScript + build produksi
npm run preview  # melihat hasil build produksi
```

## Halaman yang tersedia

### Customer
- `/` — beranda dan menu
- `/products/:id` — detail produk
- `/cart` — keranjang
- `/checkout` — dialihkan ke halaman pesanan
- `/pesanan` — halaman pesanan
- `/status` — status pesanan
- `/profile` — profil customer

### Owner
- `/owner/login` — login Owner (email atau username)
- `/owner` — dashboard (wajib login)
- `/owner/transactions` — riwayat transaksi
- `/owner/transaction/:id` — detail transaksi
- `/owner/products` — manajemen produk
- `/owner/recipes` — resep dan komposisi
- `/owner/stock` — stok bahan baku
- `/owner/stock-alert` — peringatan stok
- `/owner/stock-history` — riwayat perubahan stok
- `/owner/analysis` — analisis EOQ/SS/ROP
- `/owner/analysis-detail` — detail perhitungan EOQ
- `/owner/purchase-orders` — restock dan PO
- `/owner/reports` — laporan penjualan
- `/owner/settings` — pengaturan
- `/owner/states` — state interaktif
- `/owner/menu-customization` — menu dan opsi kustomisasi
- `/owner/flexible-settings` — pengaturan fleksibel multi-owner
- `/owner/accounts` — kelola akun Owner (khusus Main Owner)

### Owner Demo (data dummy lokal)
- `/owner-demo` — dashboard demo tanpa login
- `/owner-demo/*` — semua halaman Owner dengan data dummy

Demo memakai data lokal di `src/data/demoOwnerData.ts`; tidak menulis token sesi asli dan tidak terhubung ke database produksi.

## Backend dan deployment

Arsitektur target:

- Frontend React/Vite: Cloudflare Pages
- API: Cloudflare Workers
- Database: Cloudflare D1 multi-tenant
- Gambar: Cloudflare R2

Backend Express + SQLite lama masih tersedia untuk pengembangan lokal dan sebagai sumber data lama. Port Worker, skrip import, dan prosedur deployment ada di [`DEPLOYMENT.md`](./DEPLOYMENT.md).

Perintah penting:

```bash
npm run build          # build frontend
npm run worker:test    # uji Worker dengan SQLite in-memory
npm run data:export    # export data SQLite lama ke import/sampaharu-data.sql
```

## Catatan penting

- `npm run server` menjalankan backend Express lama (demo lokal). Untuk autentikasi Owner nyata, gunakan Worker (`npx wrangler dev --config wrangler.api.toml --local`).
- Pembayaran masih memakai mode dummy; webhook sungguhan belum terhubung.
- Jangan pernah commit `.env` atau file database SQLite ke Git.
- File desain asli tetap berada di `/Users/mymac/Downloads/design sampaharu.pen` dan tidak diubah oleh proyek ini.
