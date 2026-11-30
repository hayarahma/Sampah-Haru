export type Product = {
  id: string;
  name: string;
  tag: string;
  description: string;
  price: number;
  category: string;
  available: boolean;
  visual: string;
  image?: string;
};

export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  safetyStock: number;
  rop: number;
  dailyUse: number;
  supplier: string;
};

export type RecipeItem = {
  ingredientId: string;
  amount: number;
  unit: string;
};

export type Recipe = {
  productId: string;
  items: RecipeItem[];
};

export type Transaction = {
  id: string;
  date: string;
  customer: string;
  phone?: string;
  channel: string;
  items: string;
  itemsJson?: Array<{
    productId: string;
    name: string;
    qty: number;
    options: string;
    price: number;
    subtotal: number;
  }>;
  payment: string;
  total: number;
  paymentStatus: "Lunas" | "Menunggu" | "Gagal";
  orderStatus:
    | "Selesai"
    | "Diproses"
    | "Batal"
    | "Menunggu Pembayaran"
    | "Disiapkan Barista";
  paymentReference?: string;
  note?: string;
  createdAtMs?: number;
};

export type PurchaseOrder = {
  id: string;
  supplier: string;
  item: string;
  total: number;
  eta: string;
  status: "Draf" | "Dikirim" | "Diterima";
};

export type ResellerShipment = {
  id: string;
  reseller: string;
  item: string;
  amount: number;
  unit: string;
  shippedAt: string;
  status: "Dikirim" | "Diterima";
};

export type PageContent = {
  pageKey: string;
  title: string;
  subtitle: string;
  body: string;
};

export type StockMovement = {
  id: string;
  time: string;
  ingredientId: string;
  change: number;
  source: string;
  note: string;
};

export const formatRupiah = (value: number) =>
  `Rp ${value.toLocaleString("id-ID")}`;

export const products: Product[] = [
  {
    id: "kopi-susu-gula-aren",
    name: "Kopi Susu Gula Aren",
    tag: "BEST SELLER",
    description: "Perpaduan kopi, susu, dan gula aren khas Indonesia.",
    price: 16000,
    category: "Signature Coffee",
    available: true,
    visual: "☕",
    image: "/images/products/kopi-susu-gula-aren.jpg",
  },
  {
    id: "orangecano",
    name: "Orangecano",
    tag: "SIGNATURE",
    description: "Espresso segar dengan bright citrus orange.",
    price: 14000,
    category: "Signature Coffee",
    available: true,
    visual: "🍊",
    image: "/images/products/orangecano.jpg",
  },
  {
    id: "bananacano",
    name: "Bananacano",
    tag: "NEW BLEND",
    description: "Espresso dan puree pisang cavendish yang lembut.",
    price: 14000,
    category: "Signature Coffee",
    available: true,
    visual: "🍌",
    image: "/images/products/bananacano.jpg",
  },
  {
    id: "butterscotch",
    name: "Butterscotch Latte",
    tag: "FAVORITE",
    description: "Latte manis dengan aroma butterscotch.",
    price: 18000,
    category: "Signature Coffee",
    available: true,
    visual: "🍮",
    image: "/images/products/butterscotch-latte.jpg",
  },
  {
    id: "extra-espresso",
    name: "Extra Espresso Shot",
    tag: "ADD-ON",
    description: "Tambahan shot espresso untuk minuman apa pun.",
    price: 4000,
    category: "Add-on",
    available: true,
    visual: "⚡",
  },
  {
    id: "oat-milk",
    name: "Ganti Susu Oat",
    tag: "ADD-ON",
    description: "Substitusi susu dengan oat milk.",
    price: 5000,
    category: "Add-on",
    available: true,
    visual: "🌾",
  },
];

export const ingredients: Ingredient[] = [
  {
    id: "kopi",
    name: "Biji Kopi House Blend",
    unit: "g",
    stock: 4200,
    safetyStock: 1500,
    rop: 3000,
    dailyUse: 1440,
    supplier: "Kopi Nusantara",
  },
  {
    id: "susu",
    name: "Susu Fresh Milk / UHT",
    unit: "ml",
    stock: 6800,
    safetyStock: 3000,
    rop: 8000,
    dailyUse: 3200,
    supplier: "Maju Dairy",
  },
  {
    id: "gula",
    name: "Gula Aren Cair Organik",
    unit: "ml",
    stock: 950,
    safetyStock: 1000,
    rop: 2200,
    dailyUse: 600,
    supplier: "Petani Aren Lokal",
  },
  {
    id: "pisang",
    name: "Puree Pisang Cavendish",
    unit: "ml",
    stock: 620,
    safetyStock: 800,
    rop: 1300,
    dailyUse: 420,
    supplier: "Buah Segar Nusantara",
  },
  {
    id: "jeruk",
    name: "Konsentrat Jeruk",
    unit: "ml",
    stock: 1250,
    safetyStock: 800,
    rop: 2000,
    dailyUse: 400,
    supplier: "Citrus Farm",
  },
  {
    id: "es",
    name: "Es Batu",
    unit: "g",
    stock: 24000,
    safetyStock: 8000,
    rop: 14000,
    dailyUse: 6200,
    supplier: "Outlet Pusat",
  },
];

export const recipes: Recipe[] = [
  {
    productId: "kopi-susu-gula-aren",
    items: [
      { ingredientId: "kopi", amount: 18, unit: "g" },
      { ingredientId: "susu", amount: 150, unit: "ml" },
      { ingredientId: "gula", amount: 20, unit: "ml" },
      { ingredientId: "es", amount: 120, unit: "g" },
    ],
  },
  {
    productId: "orangecano",
    items: [
      { ingredientId: "kopi", amount: 15, unit: "g" },
      { ingredientId: "jeruk", amount: 120, unit: "ml" },
      { ingredientId: "es", amount: 150, unit: "g" },
    ],
  },
  {
    productId: "bananacano",
    items: [
      { ingredientId: "kopi", amount: 15, unit: "g" },
      { ingredientId: "pisang", amount: 120, unit: "ml" },
      { ingredientId: "susu", amount: 100, unit: "ml" },
    ],
  },
  {
    productId: "butterscotch",
    items: [
      { ingredientId: "kopi", amount: 18, unit: "g" },
      { ingredientId: "susu", amount: 160, unit: "ml" },
      { ingredientId: "gula", amount: 25, unit: "ml" },
    ],
  },
];

export const transactions: Transaction[] = [
  {
    id: "#TRX-048",
    date: "26 Nov 2026 • 16:20",
    customer: "Haya Alima",
    channel: "Customer Web",
    items: "1x Kopi Susu Gula Aren, 1x Orangecano",
    payment: "QRIS",
    total: 30000,
    paymentStatus: "Lunas",
    orderStatus: "Diproses",
  },
  {
    id: "#TRX-047",
    date: "26 Nov 2026 • 16:08",
    customer: "Online Customer",
    channel: "Customer Version",
    items: "2x Bananacano",
    payment: "Tunai",
    total: 28000,
    paymentStatus: "Lunas",
    orderStatus: "Selesai",
  },
  {
    id: "#TRX-046",
    date: "26 Nov 2026 • 15:52",
    customer: "Dimas P.",
    channel: "Customer Web",
    items: "1x Butterscotch Latte",
    payment: "QRIS",
    total: 18000,
    paymentStatus: "Lunas",
    orderStatus: "Selesai",
  },
  {
    id: "#TRX-045",
    date: "26 Nov 2026 • 15:30",
    customer: "Nadia S.",
    channel: "Customer Web",
    items: "1x Orangecano, 1x Extra Espresso",
    payment: "QRIS",
    total: 18000,
    paymentStatus: "Lunas",
    orderStatus: "Selesai",
  },
  {
    id: "#TRX-044",
    date: "26 Nov 2026 • 14:55",
    customer: "Rizky A.",
    channel: "Customer Version",
    items: "1x Kopi Susu Gula Aren",
    payment: "Tunai",
    total: 16000,
    paymentStatus: "Lunas",
    orderStatus: "Selesai",
  },
];

export const purchaseOrders: PurchaseOrder[] = [
  {
    id: "#PO-089",
    supplier: "Petani Aren Lokal",
    item: "Gula Aren Cair • 3.000 ml",
    total: 2850000,
    eta: "28 Nov 2026",
    status: "Draf",
  },
  {
    id: "#PO-088",
    supplier: "Buah Segar Nusantara",
    item: "Puree Pisang • 3.000 ml",
    total: 2400000,
    eta: "29 Nov 2026",
    status: "Dikirim",
  },
  {
    id: "#PO-087",
    supplier: "Maju Dairy",
    item: "Susu Fresh Milk • 24.000 ml",
    total: 4800000,
    eta: "25 Nov 2026",
    status: "Diterima",
  },
];

export const stockMovements: StockMovement[] = [
  {
    id: "SM-004",
    time: "26 Nov 16:20",
    ingredientId: "gula",
    change: -25,
    source: "#TRX-048",
    note: "Potong stok setelah pembayaran berhasil",
  },
  {
    id: "SM-003",
    time: "26 Nov 15:52",
    ingredientId: "pisang",
    change: -120,
    source: "#TRX-046",
    note: "Potong stok setelah pembayaran berhasil",
  },
  {
    id: "SM-002",
    time: "26 Nov 11:05",
    ingredientId: "susu",
    change: -1000,
    source: "#TRX-042",
    note: "Potong stok setelah pembayaran berhasil",
  },
  {
    id: "SM-001",
    time: "25 Nov 09:30",
    ingredientId: "kopi",
    change: 5000,
    source: "#PO-088",
    note: "Stok diterima dari supplier",
  },
];

export type StockStatus = "Aman" | "Menipis" | "Kritis";

export const getStockStatus = (item: Ingredient): StockStatus => {
  if (item.stock <= item.safetyStock) return "Kritis";
  if (item.stock <= item.rop) return "Menipis";
  return "Aman";
};

export const stockBadgeClass = (status: StockStatus) => {
  if (status === "Kritis") return "badge badge-danger";
  if (status === "Menipis") return "badge badge-warn";
  return "badge badge-ok";
};

export const getIngredient = (id: string) =>
  ingredients.find((item) => item.id === id);

export const getProduct = (id: string) => products.find((item) => item.id === id);

export const calculateDeduction = (lines: { productId: string; qty: number }[]) => {
  const totals = new Map<string, { ingredientId: string; amount: number; unit: string }>();

  for (const line of lines) {
    const recipe = recipes.find((item) => item.productId === line.productId);
    if (!recipe) continue;
    for (const item of recipe.items) {
      const current = totals.get(item.ingredientId);
      const amount = item.amount * line.qty;
      if (current) {
        current.amount += amount;
      } else {
        totals.set(item.ingredientId, {
          ingredientId: item.ingredientId,
          amount,
          unit: item.unit,
        });
      }
    }
  }

  return Array.from(totals.values());
};

export const pageContentOptions: Array<{ key: string; label: string; title: string }> = [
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

export const defaultPageContents: PageContent[] = pageContentOptions.map((item) => ({
  pageKey: item.key,
  title: item.title,
  subtitle: "",
  body: "",
}));

export const getDefaultPageContent = (pathname: string): PageContent | undefined => {
  const exact = defaultPageContents.find((item) => item.pageKey === pathname);
  if (exact) return exact;
  return defaultPageContents.find((item) => {
    if (item.pageKey === "/") return false;
    const prefix = item.pageKey.replace(/:[^/]+$/, "");
    return prefix.length > 1 && pathname.startsWith(prefix);
  });
};

export const defaultFlexSettings: string[][][] = [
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
