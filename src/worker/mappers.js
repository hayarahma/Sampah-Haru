// Mapping eksplisit ke bentuk JSON lama. tenant_id sengaja tidak ikut ke frontend.
import { DEFAULT_WHATSAPP_NUMBER } from "./defaults.js";

export function parseItems(row) {
  try {
    const parsed = JSON.parse(row.items_json || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function assetUrl(tenantId, key) {
  const clean = String(key).replace(/^\/+/, "");
  return `/api/assets/${encodeURIComponent(tenantId)}/${clean}`;
}

export function resolveImageUrl(tenantId, image) {
  const value = String(image ?? "");
  if (value.startsWith("r2:")) return assetUrl(tenantId, value.slice(3));
  return value;
}

export function toProduct(row, tenantId) {
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    description: row.description,
    price: row.price,
    category: row.category,
    available: Boolean(row.available),
    visual: row.visual,
    image: resolveImageUrl(tenantId, row.image),
  };
}

export function toIngredient(row) {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    stock: row.stock,
    safetyStock: row.safety_stock,
    rop: row.rop,
    dailyUse: row.daily_use,
    supplier: row.supplier,
  };
}

export function toTransaction(row) {
  return {
    id: `#${row.id}`,
    date: row.date,
    customer: row.customer,
    phone: row.phone,
    channel: row.channel,
    items: row.items_label,
    itemsJson: parseItems(row),
    payment: row.payment,
    total: row.total,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    paymentReference: row.payment_reference,
    note: row.note ?? "",
    createdAtMs: row.created_at ?? 0,
    updatedAtMs: row.updated_at ?? 0,
    ownerUpdate: row.owner_update ?? "",
    customerId: row.customer_id ?? "",
    paidAt: row.paid_at ?? null,
    hppTotal: row.hpp_total ?? null,
    revenueTotal: row.revenue_total ?? null,
    grossProfit: row.gross_profit ?? null,
    inventoryAppliedAt: row.inventory_applied_at ?? null,
  };
}

export function toOrder(row, tenantId) {
  return {
    id: `#${row.id}`,
    customer: row.customer,
    phone: row.phone,
    payment: row.payment,
    items: parseItems(row),
    total: row.total,
    status: row.order_status,
    paymentStatus: row.payment_status,
    createdAt: row.date,
    createdAtMs: row.created_at ?? 0,
    paymentReference: row.payment_reference,
    whatsappLink: row.whatsapp_link,
    note: row.note ?? "",
    channel: row.channel,
    updatedAtMs: row.updated_at ?? 0,
    ownerUpdate: row.owner_update ?? "",
    customerId: row.customer_id ?? "",
    paidAt: row.paid_at ?? null,
    hppTotal: row.hpp_total ?? null,
    revenueTotal: row.revenue_total ?? null,
    grossProfit: row.gross_profit ?? null,
    paymentProofKey: row.payment_proof_key ?? "",
    paymentProofUploadedAt: row.payment_proof_uploaded_at ?? null,
    paymentProofStatus: row.payment_proof_status ?? "",
    paymentVerifiedBy: row.payment_verified_by ?? "",
    paymentVerifiedAt: row.payment_verified_at ?? null,
    paymentRejectionReason: row.payment_rejection_reason ?? "",
    // Private proof is served only via authenticated owner endpoint; never expose public asset URL.
    paymentProofUrl: "",
  };
}

export function toMovement(row) {
  return {
    id: row.id,
    time: row.time,
    ingredientId: row.ingredient_id,
    change: row.change_amount,
    source: row.source,
    note: row.note,
  };
}

export function toPurchaseOrder(row) {
  return {
    id: `#${row.id}`,
    supplier: row.supplier,
    item: row.item,
    total: row.total,
    eta: row.eta,
    status: row.status,
  };
}

export function toResellerShipment(row) {
  return {
    id: `#${row.id}`,
    reseller: row.reseller,
    item: row.item,
    amount: row.amount,
    unit: row.unit,
    shippedAt: row.shipped_at,
    status: row.status,
  };
}

export function toPageContent(row) {
  return {
    pageKey: row.page_key,
    title: row.title,
    subtitle: row.subtitle,
    body: row.body,
  };
}

export function buildWhatsappLink(order, settings = {}) {
  const number = settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER;
  const brand = settings.brandName || "Sampaharu Coffee";
  const digits = String(number).replace(/\D/g, "");
  const international = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const lines = order.items.map(
    (line) =>
      `- ${line.qty}x ${line.name} (${line.options}) = Rp ${Number(line.subtotal).toLocaleString("id-ID")}`,
  );
  const message = [
    `Halo ${brand}, saya ingin mengonfirmasi pesanan website.`,
    `ID Pesanan: ${order.id}`,
    `Nama: ${order.customer}`,
    `No. WhatsApp: ${order.phone}`,
    "Pesanan:",
    ...lines,
    `Total: Rp ${Number(order.total).toLocaleString("id-ID")}`,
    `Metode bayar: ${order.payment}`,
    `Status bayar: ${order.paymentStatus}`,
  ].join("\n");
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}
