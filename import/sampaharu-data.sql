-- Data lama Sampaharu Coffee untuk Cloudflare D1.
-- Dihasilkan oleh scripts/export-legacy-data.mjs dari database SQLite lokal.
-- Database sumber tidak diubah. File ini belum dijalankan ke D1.
--
-- PERINGATAN: INSERT OR REPLACE akan menimpa baris dengan tenant_id + id yang sama.
-- Jalankan hanya setelah tenant 'sampaharu' dibuat dan Anda menyetujui import.

PRAGMA defer_foreign_keys = ON;

-- products: 6 baris
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'kopi-susu-gula-aren', 'Kopi Susu Gula Aren', 'BEST SELLER', 'Perpaduan kopi, susu, dan gula aren khas Indonesia.', 16000, 'Signature Coffee', 1, '☕', '/images/products/kopi-susu-gula-aren.jpg');
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'orangecano', 'Orangecano', 'SIGNATURE', 'Espresso segar dengan bright citrus orange.', 14000, 'Signature Coffee', 1, '🍊', '/images/products/orangecano.jpg');
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'bananacano', 'Bananacano', 'NEW BLEND', 'Espresso dan puree pisang cavendish yang lembut.', 14000, 'Signature Coffee', 1, '🍌', '/images/products/bananacano.jpg');
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'butterscotch', 'Butterscotch Latte', 'FAVORITE', 'Latte manis dengan aroma butterscotch.', 18000, 'Signature Coffee', 1, '🍮', '/images/products/butterscotch-latte.jpg');
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'extra-espresso', 'Extra Espresso Shot', 'ADD-ON', 'Tambahan shot espresso untuk minuman apa pun.', 4000, 'Add-on', 1, '⚡', '');
INSERT OR REPLACE INTO products (tenant_id, id, name, tag, description, price, category, available, visual, image) VALUES ('sampaharu', 'oat-milk', 'Ganti Susu Oat', 'ADD-ON', 'Substitusi susu dengan oat milk.', 5000, 'Add-on', 1, '🌾', '');

-- ingredients: 6 baris
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'kopi', 'Biji Kopi House Blend', 'g', 4200, 1500, 3000, 1440, 'Kopi Nusantara');
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'susu', 'Susu Fresh Milk / UHT', 'ml', 6800, 3000, 8000, 3200, 'Maju Dairy');
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'gula', 'Gula Aren Cair Organik', 'ml', 950, 1000, 2200, 600, 'Petani Aren Lokal');
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'pisang', 'Puree Pisang Cavendish', 'ml', 620, 800, 1300, 420, 'Buah Segar Nusantara');
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'jeruk', 'Konsentrat Jeruk', 'ml', 1250, 800, 2000, 400, 'Citrus Farm');
INSERT OR REPLACE INTO ingredients (tenant_id, id, name, unit, stock, safety_stock, rop, daily_use, supplier) VALUES ('sampaharu', 'es', 'Es Batu', 'g', 24000, 8000, 14000, 6200, 'Outlet Pusat');

-- recipes: 13 baris
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'kopi-susu-gula-aren', 'kopi', 18, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'kopi-susu-gula-aren', 'susu', 150, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'kopi-susu-gula-aren', 'gula', 20, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'kopi-susu-gula-aren', 'es', 120, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'orangecano', 'kopi', 15, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'orangecano', 'jeruk', 120, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'orangecano', 'es', 150, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'bananacano', 'kopi', 15, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'bananacano', 'pisang', 120, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'bananacano', 'susu', 100, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'butterscotch', 'kopi', 18, 'g');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'butterscotch', 'susu', 160, 'ml');
INSERT OR REPLACE INTO recipes (tenant_id, product_id, ingredient_id, amount, unit) VALUES ('sampaharu', 'butterscotch', 'gula', 25, 'ml');

-- orders: 5 baris
INSERT OR REPLACE INTO orders (tenant_id, id, date, customer, phone, channel, items_label, items_json, payment, total, payment_status, order_status, payment_reference, whatsapp_link, note, created_at, updated_at, owner_update) VALUES ('sampaharu', 'TRX-048', '26 Nov 2026 • 16:20', 'Haya Alima', '', 'Customer Web', '1x Kopi Susu Gula Aren, 1x Orangecano', '[]', 'QRIS', 30000, 'Lunas', 'Selesai', '', '', '', 0, 0, '');
INSERT OR REPLACE INTO orders (tenant_id, id, date, customer, phone, channel, items_label, items_json, payment, total, payment_status, order_status, payment_reference, whatsapp_link, note, created_at, updated_at, owner_update) VALUES ('sampaharu', 'TRX-047', '26 Nov 2026 • 16:08', 'Online Customer', '', 'Customer Version', '2x Bananacano', '[]', 'Tunai', 28000, 'Lunas', 'Selesai', '', '', '', 0, 0, '');
INSERT OR REPLACE INTO orders (tenant_id, id, date, customer, phone, channel, items_label, items_json, payment, total, payment_status, order_status, payment_reference, whatsapp_link, note, created_at, updated_at, owner_update) VALUES ('sampaharu', 'TRX-046', '26 Nov 2026 • 15:52', 'Dimas P.', '', 'Customer Web', '1x Butterscotch Latte', '[]', 'QRIS', 18000, 'Lunas', 'Selesai', '', '', '', 0, 0, '');
INSERT OR REPLACE INTO orders (tenant_id, id, date, customer, phone, channel, items_label, items_json, payment, total, payment_status, order_status, payment_reference, whatsapp_link, note, created_at, updated_at, owner_update) VALUES ('sampaharu', 'TRX-045', '26 Nov 2026 • 15:30', 'Nadia S.', '', 'Customer Web', '1x Orangecano, 1x Extra Espresso', '[]', 'QRIS', 18000, 'Lunas', 'Selesai', '', '', '', 0, 0, '');
INSERT OR REPLACE INTO orders (tenant_id, id, date, customer, phone, channel, items_label, items_json, payment, total, payment_status, order_status, payment_reference, whatsapp_link, note, created_at, updated_at, owner_update) VALUES ('sampaharu', 'TRX-044', '26 Nov 2026 • 14:55', 'Rizky A.', '', 'Customer Version', '1x Kopi Susu Gula Aren', '[]', 'Tunai', 16000, 'Lunas', 'Selesai', '', '', '', 0, 0, '');

-- stock_movements: 4 baris
INSERT OR REPLACE INTO stock_movements (tenant_id, id, time, ingredient_id, change_amount, source, note) VALUES ('sampaharu', 'SM-004', '26 Nov 16:20', 'gula', -25, 'TRX-048', 'Potong stok setelah pembayaran berhasil');
INSERT OR REPLACE INTO stock_movements (tenant_id, id, time, ingredient_id, change_amount, source, note) VALUES ('sampaharu', 'SM-003', '26 Nov 15:52', 'pisang', -120, 'TRX-046', 'Potong stok setelah pembayaran berhasil');
INSERT OR REPLACE INTO stock_movements (tenant_id, id, time, ingredient_id, change_amount, source, note) VALUES ('sampaharu', 'SM-002', '26 Nov 11:05', 'susu', -1000, 'TRX-042', 'Potong stok setelah pembayaran berhasil');
INSERT OR REPLACE INTO stock_movements (tenant_id, id, time, ingredient_id, change_amount, source, note) VALUES ('sampaharu', 'SM-001', '25 Nov 09:30', 'kopi', 5000, 'PO-088', 'Stok diterima dari supplier');

-- purchase_orders: 3 baris
INSERT OR REPLACE INTO purchase_orders (tenant_id, id, supplier, item, total, eta, status, stock_applied) VALUES ('sampaharu', 'PO-089', 'Petani Aren Lokal', 'Gula Aren Cair • 3.000 ml', 2850000, '28 Nov 2026', 'Draf', 0);
INSERT OR REPLACE INTO purchase_orders (tenant_id, id, supplier, item, total, eta, status, stock_applied) VALUES ('sampaharu', 'PO-088', 'Buah Segar Nusantara', 'Puree Pisang • 3.000 ml', 2400000, '29 Nov 2026', 'Dikirim', 0);
INSERT OR REPLACE INTO purchase_orders (tenant_id, id, supplier, item, total, eta, status, stock_applied) VALUES ('sampaharu', 'PO-087', 'Maju Dairy', 'Susu Fresh Milk • 24.000 ml', 4800000, '25 Nov 2026', 'Diterima', 1);

-- reseller_shipments: 3 baris
INSERT OR REPLACE INTO reseller_shipments (tenant_id, id, reseller, item, amount, unit, shipped_at, status) VALUES ('sampaharu', 'RS-014', 'Kedai Kopi Ayu', 'Kopi Susu Gula Aren', 24, 'cup', '26 Nov 2026', 'Dikirim');
INSERT OR REPLACE INTO reseller_shipments (tenant_id, id, reseller, item, amount, unit, shipped_at, status) VALUES ('sampaharu', 'RS-013', 'Warung Kopi Bahari', 'Bananacano', 12, 'cup', '24 Nov 2026', 'Diterima');
INSERT OR REPLACE INTO reseller_shipments (tenant_id, id, reseller, item, amount, unit, shipped_at, status) VALUES ('sampaharu', 'RS-012', 'Cafe Senja', 'Orangecano', 18, 'cup', '21 Nov 2026', 'Dikirim');

-- page_contents: 25 baris
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/', 'Sampaharu Coffee', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/products/:id', 'Detail Produk', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/cart', 'Keranjang', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/pesanan', 'Pemesanan', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/checkout', 'Checkout', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/status', 'Status Pesanan', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/profile', 'Akun Saya', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner', 'Dashboard Pemilik Bisnis', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/transactions', 'Riwayat Transaksi', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/transaction/:id', 'Detail Transaksi', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/products', 'Manajemen Produk', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/recipes', 'Resep & Komposisi Bahan', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/stock', 'Manajemen Stok Bahan Baku', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/stock-alert', 'Detail Peringatan Stok', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/stock-history', 'Riwayat Perubahan Stok', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/analysis', 'Analisis Persediaan', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/analysis-detail', 'Detail Perhitungan EOQ', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/purchase-orders', 'Restock & Reseller', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/reports', 'Laporan Penjualan & Profitabilitas', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/settings', 'Pengaturan', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/states', 'State Interaktif', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/menu-customization', 'Manajemen Menu & Opsi', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/flexible-settings', 'Pengaturan Fleksibel Multi-Owner', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/welcome', 'Selamat Datang', '', '');
INSERT OR REPLACE INTO page_contents (tenant_id, page_key, title, subtitle, body) VALUES ('sampaharu', '/owner/login', 'Login Owner', '', '');

-- flex_settings: 1 baris
INSERT OR REPLACE INTO flex_settings (tenant_id, key, value) VALUES ('sampaharu', 'sections', '[[["Nama Brand","Sampaharu Coffee"],["Nama Outlet","Cabang Utama"],["Jam Operasional","07.00 - 21.00 WIB"],["Status Buka/Tutup","Buka"]],[["Suhu","Dingin, Hot"],["Tingkat Manis","Normal, Less Sugar, No Sugar"],["Ukuran","Regular, Large"],["Add-on","Extra Espresso Shot"]],[["Produk","Kopi Susu Signature"],["Kopi","18 gram"],["Susu","150 ml"],["Gula Aren","20 ml"]],[["Safety Stock","25 kg"],["ROP","40 kg"],["Lead Time","2 hari"],["Supplier","Kopi Nusantara"]],[["Metode Aktif","Tunai, QRIS"],["Kode Promo","SAMPAHARU10"],["Biaya Kemasan","Rp 2.000"],["Biaya Layanan","Rp 1.500"]]]');

PRAGMA defer_foreign_keys = OFF;
