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
- `/owner` — dashboard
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

## Backend dan deployment

Aplikasi ini sudah memiliki backend Express + SQLite dan siap disiapkan untuk:

- Frontend: Cloudflare Pages
- Backend: Render Web Service dengan persistent disk

Panduan lengkap ada di [`DEPLOYMENT.md`](./DEPLOYMENT.md).

## Catatan penting

- Jalankan backend dengan `npm run server` sebelum menjalankan `npm run dev`.
- Pembayaran masih memakai mode dummy; webhook sungguhan belum terhubung.
- Jangan pernah commit `.env` atau file database SQLite ke Git.
- File desain asli tetap berada di `/Users/mymac/Downloads/design sampaharu.pen` dan tidak diubah oleh proyek ini.
