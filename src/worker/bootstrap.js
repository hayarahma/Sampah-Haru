// Susunan bootstrap mengikuti bentuk respons server Express lama.
import { d1All, d1First } from "./db.js";
import { DEFAULT_WHATSAPP_NUMBER, flexSettingsSections } from "./defaults.js";
import {
  toIngredient,
  toMovement,
  toOrder,
  toPageContent,
  toProduct,
  toPurchaseOrder,
  toResellerShipment,
  toTransaction,
} from "./mappers.js";

function cloneDefaults() {
  return flexSettingsSections.map((section) => section.map((field) => [...field]));
}

export function sectionValue(sections, label) {
  for (const section of sections) {
    for (const field of section) {
      if (field?.[0] === label) return field[1];
    }
  }
  return "";
}

export function setSectionValue(sections, label, value) {
  if (!value) return;
  for (const section of sections) {
    for (const field of section) {
      if (field?.[0] === label) {
        field[1] = value;
        return;
      }
    }
  }
}

function parseSections(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : cloneDefaults();
  } catch {
    return cloneDefaults();
  }
}

export async function loadTenantContext(env, tenantId) {
  const settingsRow = await d1First(
    env.DB,
    "SELECT * FROM tenant_settings WHERE tenant_id = ?",
    tenantId,
  );
  const flexRow = await d1First(
    env.DB,
    "SELECT value FROM flex_settings WHERE tenant_id = ? AND key = 'sections'",
    tenantId,
  );

  // flex_settings menyimpan bentuk lama secara utuh; tenant_settings mengoverride
  // field branding yang memang sudah punya kolom khusus.
  const sections = parseSections(flexRow?.value);
  setSectionValue(sections, "Nama Brand", settingsRow?.brand_name);
  setSectionValue(sections, "Jam Operasional", settingsRow?.opening_hours);
  setSectionValue(sections, "Status Buka/Tutup", settingsRow?.open_status);
  setSectionValue(sections, "Metode Aktif", settingsRow?.payment_mode);

  const brandName =
    settingsRow?.brand_name || sectionValue(sections, "Nama Brand") || "Sampaharu Coffee";
  const whatsappNumber =
    settingsRow?.whatsapp_number ||
    String(env.VITE_WHATSAPP_NUMBER || "").trim() ||
    DEFAULT_WHATSAPP_NUMBER;
  const paymentMode =
    settingsRow?.payment_mode || String(env.PAYMENT_MODE || "").trim() || "dummy";

  return {
    tenantId,
    settingsRow,
    sections,
    settings: {
      brandName,
      whatsappNumber,
      paymentMode,
      openingHours: settingsRow?.opening_hours || sectionValue(sections, "Jam Operasional"),
      openStatus: settingsRow?.open_status || sectionValue(sections, "Status Buka/Tutup"),
    },
  };
}

export async function buildBootstrap(
  env,
  context,
  { includeOwnerData = false, permissions = null } = {},
) {
  const tenantId = context.tenantId;
  // permissions = null dipakai endpoint publik dan Main Owner (akses penuh).
  // Untuk Staff, bagian data owner hanya dikembalikan jika izinnya diberikan.
  const allowed = permissions ? new Set(permissions) : null;
  const can = (permission) => !allowed || allowed.has(permission);
  const scoped = (permission, rows) => (can(permission) ? rows : []);
  const scopedAll = (permission, sql, params) =>
    can(permission) ? d1All(env.DB, sql, ...params) : Promise.resolve([]);

  const [products, pageContents] = await Promise.all([
    d1All(env.DB, "SELECT * FROM products WHERE tenant_id = ?", tenantId),
    d1All(
      env.DB,
      "SELECT * FROM page_contents WHERE tenant_id = ? ORDER BY page_key",
      tenantId,
    ),
  ]);

  const bootstrap = {
    products: products.map((row) => toProduct(row, tenantId)),
    pageContents: pageContents.map(toPageContent),
    flexSettings: context.sections,
    settings: {
      whatsappNumber: context.settings.whatsappNumber,
      paymentMode: context.settings.paymentMode,
    },
  };

  if (!includeOwnerData) return bootstrap;

  const [ingredients, recipeRows, orders, movements, purchaseOrders, shipments] =
    await Promise.all([
      scopedAll("stock", "SELECT * FROM ingredients WHERE tenant_id = ?", [tenantId]),
      scopedAll("recipes", "SELECT * FROM recipes WHERE tenant_id = ?", [tenantId]),
      scopedAll(
        "transactions",
        "SELECT * FROM orders WHERE tenant_id = ? ORDER BY id DESC",
        [tenantId],
      ),
      scopedAll(
        "stock",
        "SELECT * FROM stock_movements WHERE tenant_id = ? ORDER BY id DESC",
        [tenantId],
      ),
      scopedAll(
        "restock",
        "SELECT * FROM purchase_orders WHERE tenant_id = ? ORDER BY id DESC",
        [tenantId],
      ),
      scopedAll(
        "restock",
        "SELECT * FROM reseller_shipments WHERE tenant_id = ? ORDER BY shipped_at DESC, id DESC",
        [tenantId],
      ),
    ]);

  const recipesByProduct = new Map();
  for (const row of recipeRows) {
    if (!recipesByProduct.has(row.product_id)) recipesByProduct.set(row.product_id, []);
    recipesByProduct.get(row.product_id).push({
      ingredientId: row.ingredient_id,
      amount: row.amount,
      unit: row.unit,
    });
  }

  // Kunci tetap dikirim (array kosong) agar frontend tidak jatuh ke data contoh.
  return {
    ...bootstrap,
    ingredients: scoped("stock", ingredients).map(toIngredient),
    recipes: scoped("recipes", Array.from(recipesByProduct, ([productId, items]) => ({ productId, items }))),
    orders: scoped("transactions", orders).map((row) => toOrder(row, tenantId)),
    transactions: scoped("transactions", orders).map(toTransaction),
    stockMovements: scoped("stock", movements).map(toMovement),
    purchaseOrders: scoped("restock", purchaseOrders).map(toPurchaseOrder),
    resellerShipments: scoped("restock", shipments).map(toResellerShipment),
  };
}
