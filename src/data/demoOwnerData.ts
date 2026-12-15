import type {
  Ingredient,
  PageContent,
  Product,
  PurchaseOrder,
  Recipe,
  ResellerShipment,
  StockMovement,
  Transaction,
} from "./sampleData";
import { defaultFlexSettings, defaultPageContents } from "./sampleData";

export const demoProducts: Product[] = [
  { id: "kopi-susu-gula-aren", name: "Kopi Susu Gula Aren", tag: "Best Seller", description: "Es kopi susu dengan gula aren, creamy dan balanced.", price: 18000, category: "Signature Coffee", available: true, visual: "☕", image: "/images/products/kopi-susu-gula-aren.jpg" },
  { id: "americano", name: "Americano", tag: "Classic", description: "Espresso dengan air mineral, clean dan bold.", price: 15000, category: "Signature Coffee", available: true, visual: "☕", image: "/images/products/americano.jpg" },
  { id: "caffe-latte", name: "Caffe Latte", tag: "Creamy", description: "Espresso dengan susu segar yang lembut.", price: 22000, category: "Signature Coffee", available: true, visual: "🥛", image: "/images/products/caffe-latte.jpg" },
  { id: "matcha-latte", name: "Matcha Latte", tag: "Non Coffee", description: "Matcha premium dengan susu segar.", price: 24000, category: "Non Coffee", available: true, visual: "🍵", image: "/images/products/matcha-latte.jpg" },
  { id: "orangecano", name: "Orangecano", tag: "Refreshing", description: "Perpaduan espresso dan jus jeruk segar.", price: 23000, category: "Signature Coffee", available: true, visual: "🍊", image: "/images/products/orangecano.jpg" },
  { id: "bananacano", name: "Bananacano", tag: "Unique", description: "Espresso dengan susu dan rasa pisang yang unik.", price: 23000, category: "Signature Coffee", available: true, visual: "🍌", image: "/images/products/bananacano.jpg" },
];

export const demoIngredients: Ingredient[] = [
  { id: "kopi", name: "Biji Kopi Arabica", unit: "gram", stock: 2500, safetyStock: 500, rop: 800, dailyUse: 180, supplier: "Kopi Nusantara" },
  { id: "susu", name: "Susu Fresh Milk", unit: "ml", stock: 8000, safetyStock: 1500, rop: 2500, dailyUse: 900, supplier: "Dairy Local" },
  { id: "gula-aren", name: "Gula Aren Cair", unit: "ml", stock: 3000, safetyStock: 500, rop: 900, dailyUse: 250, supplier: "Gula Aren Cirebon" },
  { id: "es", name: "Es Batu", unit: "gram", stock: 12000, safetyStock: 2000, rop: 3000, dailyUse: 1500, supplier: "Internal" },
  { id: "matcha", name: "Bubuk Matcha", unit: "gram", stock: 400, safetyStock: 100, rop: 150, dailyUse: 30, supplier: "Matcha Supplier" },
  { id: "jeruk", name: "Jeruk Segar", unit: "ml", stock: 2500, safetyStock: 500, rop: 800, dailyUse: 200, supplier: "Pasar Lokal" },
  { id: "cup", name: "Cup 16oz", unit: "pcs", stock: 180, safetyStock: 50, rop: 80, dailyUse: 25, supplier: "Packaging Store" },
];

export const demoRecipes: Recipe[] = [
  { productId: "kopi-susu-gula-aren", items: [{ ingredientId: "kopi", amount: 18, unit: "gram" }, { ingredientId: "susu", amount: 120, unit: "ml" }, { ingredientId: "gula-aren", amount: 20, unit: "ml" }, { ingredientId: "es", amount: 120, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
  { productId: "americano", items: [{ ingredientId: "kopi", amount: 18, unit: "gram" }, { ingredientId: "es", amount: 120, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
  { productId: "caffe-latte", items: [{ ingredientId: "kopi", amount: 18, unit: "gram" }, { ingredientId: "susu", amount: 150, unit: "ml" }, { ingredientId: "es", amount: 100, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
  { productId: "matcha-latte", items: [{ ingredientId: "matcha", amount: 8, unit: "gram" }, { ingredientId: "susu", amount: 150, unit: "ml" }, { ingredientId: "es", amount: 100, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
  { productId: "orangecano", items: [{ ingredientId: "kopi", amount: 18, unit: "gram" }, { ingredientId: "jeruk", amount: 100, unit: "ml" }, { ingredientId: "es", amount: 120, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
  { productId: "bananacano", items: [{ ingredientId: "kopi", amount: 18, unit: "gram" }, { ingredientId: "susu", amount: 120, unit: "ml" }, { ingredientId: "es", amount: 100, unit: "gram" }, { ingredientId: "cup", amount: 1, unit: "pcs" }] },
];

const now = Date.now();
export const demoTransactions: Transaction[] = [
  { id: "#TRX-1001", date: "08 Dec 2026, 09:10", customer: "Raka Pratama", phone: "081234567890", channel: "Ambil di outlet", items: "2x Kopi Susu Gula Aren (Iced)", itemsJson: [{ productId: "kopi-susu-gula-aren", name: "Kopi Susu Gula Aren", qty: 2, options: "Iced • Less Sugar", price: 18000, subtotal: 36000 }], payment: "QRIS Manual", total: 36000, paymentStatus: "Lunas", orderStatus: "Selesai", createdAtMs: now - 3600_000, note: "Less ice" },
  { id: "#TRX-1002", date: "08 Dec 2026, 09:45", customer: "Nadia Ayu", phone: "085678901234", channel: "Ambil di outlet", items: "1x Caffe Latte (Hot)", itemsJson: [{ productId: "caffe-latte", name: "Caffe Latte", qty: 1, options: "Hot • Normal", price: 22000, subtotal: 22000 }], payment: "Tunai di Outlet", total: 22000, paymentStatus: "Lunas", orderStatus: "Disiapkan Barista", createdAtMs: now - 2400_000, note: "" },
  { id: "#TRX-1003", date: "08 Dec 2026, 10:15", customer: "Dimas Putra", phone: "082233445566", channel: "Ambil di outlet", items: "1x Matcha Latte, 1x Americano", itemsJson: [{ productId: "matcha-latte", name: "Matcha Latte", qty: 1, options: "Iced • Normal", price: 24000, subtotal: 24000 }, { productId: "americano", name: "Americano", qty: 1, options: "Iced • No Sugar", price: 15000, subtotal: 15000 }], payment: "QRIS Manual", total: 39000, paymentStatus: "Menunggu", orderStatus: "Menunggu Pembayaran", createdAtMs: now - 1200_000, paymentProofStatus: "pending", note: "" },
  { id: "#TRX-1004", date: "07 Dec 2026, 16:20", customer: "Sari Melati", phone: "081355667788", channel: "Ambil di outlet", items: "1x Orangecano", itemsJson: [{ productId: "orangecano", name: "Orangecano", qty: 1, options: "Iced", price: 23000, subtotal: 23000 }], payment: "QRIS Manual", total: 23000, paymentStatus: "Lunas", orderStatus: "Selesai", createdAtMs: now - 86400_000, note: "" },
  { id: "#TRX-1005", date: "07 Dec 2026, 14:05", customer: "Bima", phone: "081122334455", channel: "Ambil di outlet", items: "2x Americano", itemsJson: [{ productId: "americano", name: "Americano", qty: 2, options: "Hot", price: 15000, subtotal: 30000 }], payment: "Tunai di Outlet", total: 30000, paymentStatus: "Lunas", orderStatus: "Selesai", createdAtMs: now - 90000_000, note: "" },
];

export const demoMovements: StockMovement[] = [
  { id: "SM-DEMO-1", time: "08 Dec 2026, 09:10", ingredientId: "kopi", change: -36, source: "#TRX-1001", note: "Potong stok otomatis setelah pembayaran lunas (berdasarkan resep)" },
  { id: "SM-DEMO-2", time: "08 Dec 2026, 09:10", ingredientId: "susu", change: -240, source: "#TRX-1001", note: "Potong stok otomatis setelah pembayaran lunas (berdasarkan resep)" },
  { id: "SM-DEMO-3", time: "08 Dec 2026, 09:10", ingredientId: "gula-aren", change: -40, source: "#TRX-1001", note: "Potong stok otomatis setelah pembayaran lunas (berdasarkan resep)" },
  { id: "SM-DEMO-4", time: "07 Dec 2026, 08:00", ingredientId: "susu", change: 2000, source: "Opname", note: "Restock susu fresh milk" },
];

export const demoPurchaseOrders: PurchaseOrder[] = [
  { id: "PO-001", supplier: "Kopi Nusantara", item: "Biji Kopi Arabica 5kg", total: 750000, eta: "10 Dec 2026", status: "Dikirim" },
  { id: "PO-002", supplier: "Dairy Local", item: "Susu Fresh Milk 10L", total: 220000, eta: "09 Dec 2026", status: "Diterima" },
];

export const demoResellerShipments: ResellerShipment[] = [
  { id: "#RS-001", reseller: "Reseller A", item: "Kopi Susu Gula Aren (bottled)", amount: 20, unit: "botol", shippedAt: "07 Dec 2026", status: "Diterima" },
];

export const demoPageContents: PageContent[] = defaultPageContents.map((p) => ({ ...p }));
export const demoFlexSettings = defaultFlexSettings.map((section) => section.map((field) => [...field]));

export const demoBootstrap = {
  products: demoProducts,
  ingredients: demoIngredients,
  recipes: demoRecipes,
  orders: demoTransactions.map((t) => ({
    id: t.id,
    customer: t.customer,
    phone: t.phone || "",
    payment: t.payment,
    items: (t.itemsJson || []).map((i) => ({ productId: i.productId, qty: i.qty, options: i.options, name: i.name, price: i.price, subtotal: i.subtotal })),
    total: t.total,
    status: t.orderStatus,
    paymentStatus: t.paymentStatus,
    createdAt: t.date,
    createdAtMs: t.createdAtMs,
    note: t.note || "",
    channel: t.channel,
    paymentReference: "",
    whatsappLink: "",
  })),
  transactions: demoTransactions,
  stockMovements: demoMovements,
  purchaseOrders: demoPurchaseOrders,
  resellerShipments: demoResellerShipments,
  pageContents: demoPageContents,
  flexSettings: demoFlexSettings,
  settings: { whatsappNumber: "6281234567890", paymentMode: "manual_qris" },
};
