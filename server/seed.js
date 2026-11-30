export const products = [
  { id: "kopi-susu-gula-aren", name: "Kopi Susu Gula Aren", tag: "BEST SELLER", description: "Perpaduan kopi, susu, dan gula aren khas Indonesia.", price: 16000, category: "Signature Coffee", available: 1, visual: "☕", image: "/images/products/kopi-susu-gula-aren.jpg" },
  { id: "orangecano", name: "Orangecano", tag: "SIGNATURE", description: "Espresso segar dengan bright citrus orange.", price: 14000, category: "Signature Coffee", available: 1, visual: "🍊", image: "/images/products/orangecano.jpg" },
  { id: "bananacano", name: "Bananacano", tag: "NEW BLEND", description: "Espresso dan puree pisang cavendish yang lembut.", price: 14000, category: "Signature Coffee", available: 1, visual: "🍌", image: "/images/products/bananacano.jpg" },
  { id: "butterscotch", name: "Butterscotch Latte", tag: "FAVORITE", description: "Latte manis dengan aroma butterscotch.", price: 18000, category: "Signature Coffee", available: 1, visual: "🍮", image: "/images/products/butterscotch-latte.jpg" },
  { id: "extra-espresso", name: "Extra Espresso Shot", tag: "ADD-ON", description: "Tambahan shot espresso untuk minuman apa pun.", price: 4000, category: "Add-on", available: 1, visual: "⚡" },
  { id: "oat-milk", name: "Ganti Susu Oat", tag: "ADD-ON", description: "Substitusi susu dengan oat milk.", price: 5000, category: "Add-on", available: 1, visual: "🌾" },
];

export const ingredients = [
  { id: "kopi", name: "Biji Kopi House Blend", unit: "g", stock: 4200, safety_stock: 1500, rop: 3000, daily_use: 1440, supplier: "Kopi Nusantara" },
  { id: "susu", name: "Susu Fresh Milk / UHT", unit: "ml", stock: 6800, safety_stock: 3000, rop: 8000, daily_use: 3200, supplier: "Maju Dairy" },
  { id: "gula", name: "Gula Aren Cair Organik", unit: "ml", stock: 950, safety_stock: 1000, rop: 2200, daily_use: 600, supplier: "Petani Aren Lokal" },
  { id: "pisang", name: "Puree Pisang Cavendish", unit: "ml", stock: 620, safety_stock: 800, rop: 1300, daily_use: 420, supplier: "Buah Segar Nusantara" },
  { id: "jeruk", name: "Konsentrat Jeruk", unit: "ml", stock: 1250, safety_stock: 800, rop: 2000, daily_use: 400, supplier: "Citrus Farm" },
  { id: "es", name: "Es Batu", unit: "g", stock: 24000, safety_stock: 8000, rop: 14000, daily_use: 6200, supplier: "Outlet Pusat" },
];

export const recipes = [
  { product_id: "kopi-susu-gula-aren", ingredient_id: "kopi", amount: 18, unit: "g" },
  { product_id: "kopi-susu-gula-aren", ingredient_id: "susu", amount: 150, unit: "ml" },
  { product_id: "kopi-susu-gula-aren", ingredient_id: "gula", amount: 20, unit: "ml" },
  { product_id: "kopi-susu-gula-aren", ingredient_id: "es", amount: 120, unit: "g" },
  { product_id: "orangecano", ingredient_id: "kopi", amount: 15, unit: "g" },
  { product_id: "orangecano", ingredient_id: "jeruk", amount: 120, unit: "ml" },
  { product_id: "orangecano", ingredient_id: "es", amount: 150, unit: "g" },
  { product_id: "bananacano", ingredient_id: "kopi", amount: 15, unit: "g" },
  { product_id: "bananacano", ingredient_id: "pisang", amount: 120, unit: "ml" },
  { product_id: "bananacano", ingredient_id: "susu", amount: 100, unit: "ml" },
  { product_id: "butterscotch", ingredient_id: "kopi", amount: 18, unit: "g" },
  { product_id: "butterscotch", ingredient_id: "susu", amount: 160, unit: "ml" },
  { product_id: "butterscotch", ingredient_id: "gula", amount: 25, unit: "ml" },
];

export const transactions = [
  { id: "TRX-048", date: "26 Nov 2026 • 16:20", customer: "Haya Alima", channel: "Customer Web", items: "1x Kopi Susu Gula Aren, 1x Orangecano", payment_method: "QRIS", total: 30000, payment_status: "Lunas", order_status: "Diproses" },
  { id: "TRX-047", date: "26 Nov 2026 • 16:08", customer: "Online Customer", channel: "Customer Version", items: "2x Bananacano", payment_method: "Tunai", total: 28000, payment_status: "Lunas", order_status: "Selesai" },
  { id: "TRX-046", date: "26 Nov 2026 • 15:52", customer: "Dimas P.", channel: "Customer Web", items: "1x Butterscotch Latte", payment_method: "QRIS", total: 18000, payment_status: "Lunas", order_status: "Selesai" },
  { id: "TRX-045", date: "26 Nov 2026 • 15:30", customer: "Nadia S.", channel: "Customer Web", items: "1x Orangecano, 1x Extra Espresso", payment_method: "QRIS", total: 18000, payment_status: "Lunas", order_status: "Selesai" },
  { id: "TRX-044", date: "26 Nov 2026 • 14:55", customer: "Rizky A.", channel: "Customer Version", items: "1x Kopi Susu Gula Aren", payment_method: "Tunai", total: 16000, payment_status: "Lunas", order_status: "Selesai" },
];

export const purchaseOrders = [
  { id: "PO-089", supplier: "Petani Aren Lokal", item: "Gula Aren Cair • 3.000 ml", total: 2850000, eta: "28 Nov 2026", status: "Draf" },
  { id: "PO-088", supplier: "Buah Segar Nusantara", item: "Puree Pisang • 3.000 ml", total: 2400000, eta: "29 Nov 2026", status: "Dikirim" },
  { id: "PO-087", supplier: "Maju Dairy", item: "Susu Fresh Milk • 24.000 ml", total: 4800000, eta: "25 Nov 2026", status: "Diterima" },
];

export const stockMovements = [
  { id: "SM-004", time: "26 Nov 16:20", ingredient_id: "gula", change: -25, source: "TRX-048", note: "Potong stok setelah pembayaran berhasil" },
  { id: "SM-003", time: "26 Nov 15:52", ingredient_id: "pisang", change: -120, source: "TRX-046", note: "Potong stok setelah pembayaran berhasil" },
  { id: "SM-002", time: "26 Nov 11:05", ingredient_id: "susu", change: -1000, source: "TRX-042", note: "Potong stok setelah pembayaran berhasil" },
  { id: "SM-001", time: "25 Nov 09:30", ingredient_id: "kopi", change: 5000, source: "PO-088", note: "Stok diterima dari supplier" },
];

export const resellerShipments = [
  { id: "RS-014", reseller: "Kedai Kopi Ayu", item: "Kopi Susu Gula Aren", amount: 24, unit: "cup", shipped_at: "26 Nov 2026", status: "Dikirim" },
  { id: "RS-013", reseller: "Warung Kopi Bahari", item: "Bananacano", amount: 12, unit: "cup", shipped_at: "24 Nov 2026", status: "Diterima" },
  { id: "RS-012", reseller: "Cafe Senja", item: "Orangecano", amount: 18, unit: "cup", shipped_at: "21 Nov 2026", status: "Dikirim" },
];

export const pageContentPages = [
  { key: "/", label: "Beranda Customer", title: "Sampaharu Coffee" },
  { key: "/products/:id", label: "Detail Produk", title: "Detail Produk" },
  { key: "/cart", label: "Keranjang", title: "Keranjang" },
  { key: "/pesanan", label: "Pemesanan", title: "Pemesanan" },
  { key: "/checkout", label: "Checkout", title: "Checkout" },
  { key: "/status", label: "Status Pesanan", title: "Status Pesanan" },
  { key: "/profile", label: "Akun Customer", title: "Akun Saya" },
  { key: "/owner", label: "Dashboard Owner", title: "Dashboard Pemilik Bisnis" },
  { key: "/owner/transactions", label: "Riwayat Transaksi", title: "Riwayat Transaksi" },
  { key: "/owner/transaction/:id", label: "Detail Transaksi", title: "Detail Transaksi" },
  { key: "/owner/products", label: "Manajemen Produk", title: "Manajemen Produk" },
  { key: "/owner/recipes", label: "Resep & Komposisi", title: "Resep & Komposisi Bahan" },
  { key: "/owner/stock", label: "Stok Bahan Baku", title: "Manajemen Stok Bahan Baku" },
  { key: "/owner/stock-alert", label: "Peringatan Stok", title: "Detail Peringatan Stok" },
  { key: "/owner/stock-history", label: "Riwayat Stok", title: "Riwayat Perubahan Stok" },
  { key: "/owner/analysis", label: "Analisis Persediaan", title: "Analisis Persediaan" },
  { key: "/owner/analysis-detail", label: "Detail EOQ", title: "Detail Perhitungan EOQ" },
  { key: "/owner/purchase-orders", label: "Restock & Reseller", title: "Restock & Reseller" },
  { key: "/owner/reports", label: "Laporan Penjualan", title: "Laporan Penjualan & Profitabilitas" },
  { key: "/owner/settings", label: "Pengaturan Umum", title: "Pengaturan" },
  { key: "/owner/states", label: "State Interaktif", title: "State Interaktif" },
  { key: "/owner/menu-customization", label: "Menu & Opsi", title: "Manajemen Menu & Opsi" },
  { key: "/owner/flexible-settings", label: "Pengaturan Fleksibel", title: "Pengaturan Fleksibel Multi-Owner" },
  { key: "/welcome", label: "Halaman Selamat Datang", title: "Selamat Datang" },
  { key: "/owner/login", label: "Login Owner", title: "Login Owner" },
];

export const flexSettingsSections = [
  [
    ["Nama Brand", "Sampaharu Coffee"],
    ["Nama Outlet", "Cabang Utama"],
    ["Jam Operasional", "07.00 - 21.00 WIB"],
    ["Status Buka/Tutup", "Buka"],
  ],
  [
    ["Suhu", "Dingin, Hot"],
    ["Tingkat Manis", "Normal, Less Sugar, No Sugar"],
    ["Ukuran", "Regular, Large"],
    ["Add-on", "Extra Espresso Shot"],
  ],
  [
    ["Produk", "Kopi Susu Signature"],
    ["Kopi", "18 gram"],
    ["Susu", "150 ml"],
    ["Gula Aren", "20 ml"],
  ],
  [
    ["Safety Stock", "25 kg"],
    ["ROP", "40 kg"],
    ["Lead Time", "2 hari"],
    ["Supplier", "Kopi Nusantara"],
  ],
  [
    ["Metode Aktif", "Tunai, QRIS"],
    ["Kode Promo", "SAMPAHARU10"],
    ["Biaya Kemasan", "Rp 2.000"],
    ["Biaya Layanan", "Rp 1.500"],
  ],
];
