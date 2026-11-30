export const DEFAULT_WHATSAPP_NUMBER = "082313743980";

export function normalizeWhatsappNumber(number: string) {
  const digits = number.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

export function whatsappUrl(number: string, message: string) {
  return `https://wa.me/${normalizeWhatsappNumber(number)}?text=${encodeURIComponent(message)}`;
}

type MessageLine = {
  qty: number;
  name: string;
  options: string;
  subtotal: number;
};

export function buildOrderMessage(order: {
  id: string;
  customer: string;
  phone: string;
  items: MessageLine[];
  total: number;
  payment: string;
  paymentStatus?: string;
  note?: string;
}) {
  const lines = order.items.map(
    (line) =>
      `- ${line.qty}x ${line.name} (${line.options}) = Rp ${line.subtotal.toLocaleString("id-ID")}`,
  );
  return [
    "Halo Sampaharu Coffee, saya ingin mengonfirmasi pesanan website.",
    `ID Pesanan: ${order.id}`,
    `Nama: ${order.customer}`,
    `No. WhatsApp: ${order.phone}`,
    "Pesanan:",
    ...lines,
    `Total: Rp ${order.total.toLocaleString("id-ID")}`,
    `Metode bayar: ${order.payment}`,
    ...(order.paymentStatus ? [`Status bayar: ${order.paymentStatus}`] : []),
    ...(order.note ? [`Catatan: ${order.note}`] : []),
  ].join("\n");
}

export function buildProductMessage(productName: string) {
  return `Halo Sampaharu Coffee, saya ingin bertanya tentang ${productName}.`;
}
