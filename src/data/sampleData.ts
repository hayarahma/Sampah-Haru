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
  updatedAtMs?: number;
  ownerUpdate?: string;
  customerId?: string;
  paidAt?: number | null;
  hppTotal?: number | null;
  revenueTotal?: number | null;
  grossProfit?: number | null;
  inventoryAppliedAt?: number | null;
  paymentProofKey?: string;
  paymentProofUploadedAt?: number | null;
  paymentProofStatus?: string;
  paymentVerifiedBy?: string;
  paymentVerifiedAt?: number | null;
  paymentRejectionReason?: string;
  paymentProofUrl?: string;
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

export const products: Product[] = [];

export const ingredients: Ingredient[] = [];

export const recipes: Recipe[] = [];

export const transactions: Transaction[] = [];

export const purchaseOrders: PurchaseOrder[] = [];

export const stockMovements: StockMovement[] = [];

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
