// Nilai template untuk tenant baru. Disalin dari data seed lama agar UI tidak berubah.
export const DEFAULT_WHATSAPP_NUMBER = "082313743980";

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

export const receivedStock = {
  "PO-089": { ingredientId: "gula", amount: 3000, unit: "ml" },
  "PO-088": { ingredientId: "pisang", amount: 3000, unit: "ml" },
  "PO-087": { ingredientId: "susu", amount: 24000, unit: "ml" },
};

export const ORDER_STATUSES = [
  "Menunggu Pembayaran",
  "Disiapkan Barista",
  "Diproses",
  "Selesai",
  "Batal",
];

export const PAYMENT_STATUSES = ["Menunggu", "Lunas", "Gagal"];
