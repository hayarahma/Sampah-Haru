import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  defaultFlexSettings,
  defaultPageContents,
  ingredients as initialIngredients,
  products as initialProducts,
  purchaseOrders as initialPurchaseOrders,
  recipes as initialRecipes,
  transactions as initialTransactions,
  type Ingredient,
  type PageContent,
  type Product,
  type PurchaseOrder,
  type Recipe,
  type RecipeItem,
  type ResellerShipment,
  type StockMovement,
  type Transaction,
} from "../data/sampleData";
import { DEFAULT_WHATSAPP_NUMBER } from "../lib/whatsapp";
import { demoBootstrap } from "../data/demoOwnerData";

function resolveApiUrl() {
  const configured = String(import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");
  if (configured) {
    const markdown = configured.match(/^\[([^\]]+)\]\([^)]+\)$/);
    return markdown ? markdown[1] : configured;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "http://localhost:4000/api";
  }
  return "https://sampaharu-api.hayarahma513.workers.dev/api";
}
const API_URL = resolveApiUrl();
export const apiBase = API_URL;

const OWNER_TOKEN_KEY = "sampaharu.owner-token.v1";
let ownerToken = "";
try {
  if (typeof window !== "undefined") {
    ownerToken = window.localStorage.getItem(OWNER_TOKEN_KEY) || "";
  }
} catch {
  ownerToken = "";
}

export function hasOwnerSession(): boolean {
  return Boolean(ownerToken);
}

export function setOwnerToken(token: string | null) {
  ownerToken = token ?? "";
  try {
    if (ownerToken) {
      window.localStorage.setItem(OWNER_TOKEN_KEY, ownerToken);
    } else {
      window.localStorage.removeItem(OWNER_TOKEN_KEY);
    }
  } catch {
    // Browser tidak mengizinkan localStorage; token tetap tersimpan di memori.
  }
}

export async function logoutOwner() {
  const token = ownerToken;
  if (token) {
    try {
      await fetch(`${API_URL}/owner/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Abaikan error jaringan; sesi server akan kedaluwarsa sendiri.
    }
  }
  setOwnerToken(null);
}

export type OwnerSessionInfo = {
  ok: boolean;
  id?: string;
  email: string;
  username?: string;
  name?: string;
  role?: "main_owner" | "staff" | "owner";
  isMain?: boolean;
  permissions?: string[];
};

export function isDemoOwnerMode() {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/owner-demo");
}

export async function getOwnerSession() {
  if (isDemoOwnerMode()) {
    return {
      ok: true,
      id: "demo-owner",
      email: "owner.demo@sampaharu.local",
      name: "Owner Demo",
      role: "main_owner",
      isMain: true,
      permissions: ["transactions", "products", "recipes", "stock", "analysis", "restock", "reports", "settings", "menu", "flexible"],
    } as OwnerSessionInfo;
  }
  return api<OwnerSessionInfo>("/owner/session");
}

// --- Customer auth (separate token, same storage pattern) ---
const CUSTOMER_TOKEN_KEY = "sampaharu.customer-token.v1";
let customerToken = "";
try {
  if (typeof window !== "undefined") customerToken = window.localStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
} catch { customerToken = ""; }

export function hasCustomerSession(): boolean { return Boolean(customerToken); }
export function setCustomerToken(token: string | null) {
  customerToken = token ?? "";
  try {
    if (customerToken) window.localStorage.setItem(CUSTOMER_TOKEN_KEY, customerToken);
    else window.localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {}
}

async function customerApi<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (customerToken && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${customerToken}`);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (response.status === 401 && customerToken) setCustomerToken(null);
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export type CustomerProfile = { id: string; email: string; name: string; phone: string };

export async function registerCustomer(payload: { name: string; email: string; password: string; phone?: string }) {
  const data = await customerApi<{ token: string; customer: CustomerProfile }>("/customer/register", { method: "POST", body: JSON.stringify(payload) });
  setCustomerToken(data.token);
  return data;
}
export async function loginCustomer(payload: { email: string; password: string }) {
  const data = await customerApi<{ token: string; customer: CustomerProfile }>("/customer/login", { method: "POST", body: JSON.stringify(payload) });
  setCustomerToken(data.token);
  return data;
}
export async function getCustomerSession() {
  return customerApi<{ customer: CustomerProfile }>("/customer/session");
}
export async function logoutCustomer() {
  try { await customerApi<{ ok: boolean }>("/customer/logout", { method: "POST" }); } finally { setCustomerToken(null); }
}
export async function fetchMyOrders() {
  return customerApi<{ orders: Order[] }>("/customer/orders");
}

export async function getPaymentSettings() {
  return api<{ paymentSettings: { qrisEnabled:boolean; qrisMerchantName:string; qrisInstructions:string; qrisImageUrl:string; paymentMode?:string } }>("/payment-settings");
}

export async function uploadPaymentProof(orderId: string, file: File, phone?: string) {
  const b64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => { const r = String(reader.result||''); resolve(r.includes(',') ? r.split(',')[1] : r); };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
  const body = JSON.stringify({ dataBase64: b64, contentType: file.type, phone: phone || '' });
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (customerToken) headers.set('Authorization', `Bearer ${customerToken}`);
  const res = await fetch(`${API_URL}/orders/${encodeURIComponent(orderId.replace(/^#/,''))}/payment-proof`, { method:'POST', headers, body });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error((data as any).error || `HTTP ${res.status}`);
  return data as { order: Order; message?: string };
}

export async function ownerVerifyPayment(orderId: string, action: 'approve'|'reject', reason?: string) {
  return api<{ order: Order; message?: string }>(`/owner/orders/${encodeURIComponent(orderId.replace(/^#/,''))}/verify-payment`, {
    method: 'POST', body: JSON.stringify({ action, reason: reason || '' })
  });
}

export async function fetchOwnerPaymentProofBlob(orderId: string) {
  const headers = new Headers();
  if (ownerToken) headers.set('Authorization', `Bearer ${ownerToken}`);
  const res = await fetch(`${API_URL}/owner/orders/${encodeURIComponent(orderId.replace(/^#/,''))}/payment-proof`, { headers });
  if (!res.ok) {
    const data = await res.json().catch(()=>({}));
    throw new Error((data as any).error || `HTTP ${res.status}`);
  }
  return res.blob();
}


export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const demo = isDemoOwnerMode();
  if (demo && init?.method && init.method.toUpperCase() !== "GET") {
    throw new Error("Mode demo: aksi dinonaktifkan.");
  }
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  // Token produksi tidak pernah dipakai dari halaman demo.
  if (ownerToken && !demo && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${ownerToken}`);
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (response.status === 401 && ownerToken) {
    setOwnerToken(null);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export type OwnerAccount = {
  id: string;
  email: string;
  username?: string;
  name: string;
  role: string;
  status?: string;
  isMain?: boolean;
  permissions?: string[];
  createdAt: number;
  isCurrent: boolean;
};

export type OwnerAccountsState = {
  canRegister: boolean;
  maxOwners: number;
  activeCount?: number;
  slotsLeft?: number;
  currentUserId: string | null;
  currentIsMain?: boolean;
  owners: OwnerAccount[];
  inactiveOwners?: OwnerAccount[];
};

export type OwnerInvite = {
  id: string;
  permissions: string[];
  expiresAt: number;
  usedAt?: number | null;
  revokedAt?: number | null;
  createdAt: number;
  status: "active" | "used" | "expired" | "revoked";
};

export async function loginOwner(identifier: string, password: string) {
  const data = await api<{
    token: string;
    demo?: boolean;
    email?: string;
    username?: string;
    name?: string;
    role?: string;
    isMain?: boolean;
    permissions?: string[];
  }>("/owner/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
  setOwnerToken(data.token);
  return data;
}

export async function getOwnerRegistrationStatus() {
  return api<{
    canRegister: boolean;
    publicRegistration?: boolean;
    approvalRequired?: boolean;
    adminManaged?: boolean;
    inviteRequired?: boolean;
    maxOwners: number;
    activeCount?: number;
    slotsLeft?: number;
    hasOwner?: boolean;
    pendingCount?: number;
  }>("/owner/registration-status");
}

export type OwnerInviteInfo = {
  valid: boolean;
  reason?: string;
  tenantName?: string;
  role?: string;
  permissions?: string[];
  expiresAt?: number | null;
  activeCount?: number;
  maxOwners?: number;
  slotsLeft?: number;
};

export async function getOwnerInviteInfo(code: string) {
  return api<OwnerInviteInfo>(`/owner/invite-info?code=${encodeURIComponent(code)}`);
}

export async function registerOwnerWithInvite(payload: {
  code: string;
  name: string;
  email: string;
  username: string;
  password: string;
}) {
  const data = await api<{ token: string; demo?: boolean; email?: string; username?: string; name?: string; isMain?: boolean; permissions?: string[] }>("/owner/register-invite", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setOwnerToken(data.token);
  return data;
}

export type OwnerRegistrationRequestResult = {
  ok: boolean;
  status: "pending";
  message?: string;
};

// Pendaftaran publik selalu menghasilkan permintaan pending. Tidak ada token
// yang disimpan sebelum Main Owner menyetujui akun.
export async function registerOwnerRequest(payload: {
  name: string;
  email: string;
  username: string;
  password: string;
}) {
  return api<OwnerRegistrationRequestResult>("/owner/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** @deprecated Gunakan registerOwnerRequest; tetap dipertahankan untuk kompatibilitas. */
export async function registerOwner(name: string, email: string, password: string) {
  return registerOwnerRequest({ name, email, username: "", password });
}

export async function registerFirstOwner(email: string, password: string) {
  // backward compat: sekarang tetap butuh persetujuan Main Owner.
  return registerOwner("Owner", email, password);
}

export type OwnerRegistrationRequest = {
  id: string;
  name: string;
  email: string;
  username: string;
  permissions: string[];
  status: "pending" | "approved" | "rejected";
  reviewNote: string;
  reviewedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type OwnerRegistrationRequestsState = {
  requests: OwnerRegistrationRequest[];
  pendingCount: number;
  activeCount: number;
  maxOwners: number;
};

export async function listOwnerRegistrationRequests() {
  return api<OwnerRegistrationRequestsState>("/owner/registration-requests");
}

export async function approveOwnerRegistrationRequest(id: string, permissions: string[]) {
  return api<{
    ok: boolean;
    status: "approved";
    account?: { id: string; email: string; username: string; name: string; permissions: string[] };
  }>(`/owner/registration-requests/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    body: JSON.stringify({ permissions }),
  });
}

export async function rejectOwnerRegistrationRequest(id: string, note = "") {
  return api<{ ok: boolean; status: "rejected" }>(
    `/owner/registration-requests/${encodeURIComponent(id)}/reject`,
    { method: "POST", body: JSON.stringify({ note }) },
  );
}

export async function listOwnerAccounts() {
  return api<OwnerAccountsState>("/owner/accounts");
}

export async function addOwnerAccount(
  name: string,
  email: string,
  password: string,
  username?: string,
  permissions?: string[],
) {
  return api<OwnerAccountsState>("/owner/accounts", {
    method: "POST",
    body: JSON.stringify({ name, email, password, username: username || "", permissions }),
  });
}

export async function updateOwnerAccount(
  id: string,
  payload: {
    name: string;
    email: string;
    username?: string;
    status?: "active" | "disabled";
    permissions?: string[];
    password?: string;
  },
) {
  return api<OwnerAccountsState>(`/owner/accounts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteOwnerAccount(id: string) {
  return api<OwnerAccountsState>(`/owner/accounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function listOwnerInvites() {
  return api<{ invites: OwnerInvite[]; maxOwners: number; activeCount: number }>("/owner/invites");
}

export async function createOwnerInvite(permissions: string[], expiresInHours = 72) {
  return api<{
    invite: OwnerInvite & { code: string };
    message?: string;
  }>("/owner/invites", {
    method: "POST",
    body: JSON.stringify({ permissions, expiresInHours }),
  });
}

export async function revokeOwnerInvite(id: string) {
  return api<{ ok: boolean }>(`/owner/invites/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function changeOwnerPassword(currentPassword: string, newPassword: string) {
  return api<{ ok: boolean; message?: string }>("/owner/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan browser tidak tersedia; state tetap berjalan di memori.
  }
}

export type CartLine = {
  productId: string;
  qty: number;
  options: string;
};

export type OrderLine = CartLine & {
  name?: string;
  price?: number;
  subtotal?: number;
};

export type Order = {
  id: string;
  customer: string;
  phone: string;
  payment: string;
  items: OrderLine[];
  total: number;
  status: string;
  createdAt: string;
  createdAtMs?: number;
  paymentStatus?: string;
  paymentReference?: string;
  whatsappLink?: string;
  note?: string;
  channel?: string;
  updatedAtMs?: number;
  ownerUpdate?: string;
  customerId?: string;
  paidAt?: number | null;
  hppTotal?: number | null;
  revenueTotal?: number | null;
  grossProfit?: number | null;
  paymentProofKey?: string;
  paymentProofUploadedAt?: number | null;
  paymentProofStatus?: string;
  paymentVerifiedBy?: string;
  paymentVerifiedAt?: number | null;
  paymentRejectionReason?: string;
  paymentProofUrl?: string;
};

export type TransactionEditPatch = {
  customer: string;
  phone: string;
  payment: string;
  paymentStatus: Transaction["paymentStatus"];
  orderStatus: Transaction["orderStatus"];
  note: string;
};

export type OrderSource = "cart" | "direct";

type Bootstrap = {
  products: Product[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  orders: Order[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  purchaseOrders: PurchaseOrder[];
  resellerShipments?: ResellerShipment[];
  pageContents?: PageContent[];
  flexSettings?: string[][][];
  settings?: { whatsappNumber?: string; paymentMode?: string };
};

export type BootstrapStatus = "loading" | "ready" | "error";

type AppContextValue = {
  cart: CartLine[];
  directItem: CartLine | null;
  orders: Order[];
  movements: StockMovement[];
  stock: Ingredient[];
  productList: Product[];
  recipeList: Recipe[];
  transactionList: Transaction[];
  poList: PurchaseOrder[];
  resellerShipments: ResellerShipment[];
  pageContents: PageContent[];
  flexSettings: string[][][];
  statusNotices: Record<string, string>;
  cartCount: number;
  cartTotal: number;
  apiOnline: boolean;
  bootstrapStatus: BootstrapStatus;
  whatsappNumber: string;
  paymentMode: string;
  refresh: () => Promise<void>;
  getPageContent: (pathname: string) => PageContent | undefined;
  acknowledgeOrderUpdate: (id: string) => void;
  addToCart: (productId: string, qty?: number, options?: string) => void;
  updateQty: (productId: string, options: string, qty: number) => void;
  removeLine: (productId: string, options: string) => void;
  clearCart: () => void;
  startDirectOrder: (productId: string, qty?: number, options?: string) => void;
  clearDirectOrder: () => void;
  placeOrder: (
    customer: string,
    phone: string,
    payment: string,
    lines?: CartLine[],
    source?: OrderSource,
    note?: string,
    pickup?: string,
  ) => Promise<Order>;
  payOrder: (id: string) => Promise<void>;
  getProduct: (id: string) => Product | undefined;
  getIngredient: (id: string) => Ingredient | undefined;
  adjustStock: (id: string, delta: number) => Promise<void>;
  recordMovement: (movement: StockMovement) => void;
  updateProduct: (id: string, patch: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  updateRecipe: (productId: string, items: RecipeItem[]) => Promise<void>;
  updateTransactionStatus: (id: string, status: Transaction["orderStatus"]) => Promise<void>;
  updateTransactionDetails: (id: string, patch: TransactionEditPatch) => Promise<void>;
  updatePOStatus: (id: string, status: PurchaseOrder["status"]) => Promise<void>;
  addResellerShipment: (shipment: Omit<ResellerShipment, "id">) => Promise<void>;
  saveFlexSettings: (values: string[][][]) => Promise<void>;
  updatePageContent: (pageKey: string, patch: Partial<PageContent>) => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>(() =>
    loadLocal<CartLine[]>("sampaharu.cart.v1", []),
  );
  const [directItem, setDirectItem] = useState<CartLine | null>(() =>
    loadLocal<CartLine | null>("sampaharu.direct.v1", null),
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    loadLocal<Order[]>("sampaharu.orders.v1", []),
  );
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [stock, setStock] = useState<Ingredient[]>(() =>
    initialIngredients.map((item) => ({ ...item })),
  );
  const [productList, setProductList] = useState<Product[]>(() =>
    initialProducts.map((item) => ({ ...item })),
  );
  const [recipeList, setRecipeList] = useState<Recipe[]>(() =>
    initialRecipes.map((item) => ({ ...item, items: item.items.map((row) => ({ ...row })) })),
  );
  const [transactionList, setTransactionList] = useState<Transaction[]>(() =>
    initialTransactions.map((item) => ({ ...item })),
  );
  const [poList, setPoList] = useState<PurchaseOrder[]>(() =>
    initialPurchaseOrders.map((item) => ({ ...item })),
  );
  const [resellerShipments, setResellerShipments] = useState<ResellerShipment[]>([]);
  const [pageContents, setPageContents] = useState<PageContent[]>(() =>
    defaultPageContents.map((item) => ({ ...item })),
  );
  const [flexSettings, setFlexSettings] = useState<string[][][]>(() =>
    defaultFlexSettings.map((section) => section.map((field) => [...field])),
  );
  const [statusNotices, setStatusNotices] = useState<Record<string, string>>({});
  const statusSeen = useRef<Record<string, number>>(
    loadLocal<Record<string, number>>("sampaharu.status-seen.v1", {}),
  );
  const [apiOnline, setApiOnline] = useState(false);
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus>("loading");
  const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_WHATSAPP_NUMBER);
  const [paymentMode, setPaymentMode] = useState("dummy");

  useEffect(() => saveLocal("sampaharu.cart.v1", cart), [cart]);
  useEffect(() => saveLocal("sampaharu.direct.v1", directItem), [directItem]);
  useEffect(() => saveLocal("sampaharu.orders.v1", orders), [orders]);

  const applyBootstrap = useCallback((data: Bootstrap) => {
    setProductList(data.products ?? initialProducts);
    setStock(data.ingredients ?? initialIngredients);
    setRecipeList(data.recipes ?? initialRecipes);
    setTransactionList(data.transactions ?? initialTransactions);
    setMovements(data.stockMovements ?? []);
    setPoList(data.purchaseOrders ?? initialPurchaseOrders);
    setResellerShipments(data.resellerShipments ?? []);
    setPageContents(data.pageContents ?? defaultPageContents.map((item) => ({ ...item })));
    setFlexSettings(
      data.flexSettings ?? defaultFlexSettings.map((section) => section.map((field) => [...field])),
    );
    setWhatsappNumber(data.settings?.whatsappNumber || DEFAULT_WHATSAPP_NUMBER);
    setPaymentMode(data.settings?.paymentMode || "dummy");
  }, []);

  const refresh = useCallback(async () => {
    if (isDemoOwnerMode()) {
      applyBootstrap(demoBootstrap as unknown as Bootstrap);
      setApiOnline(false);
      setBootstrapStatus("ready");
      return;
    }
    if (!apiOnline) setBootstrapStatus("loading");
    try {
      const path = ownerToken ? "/owner/bootstrap" : "/bootstrap";
      const data = await api<Bootstrap>(path);
      applyBootstrap(data);
      setApiOnline(true);
      setBootstrapStatus("ready");
    } catch (error) {
      console.error("Gagal memuat data dari API:", error);
      setApiOnline(false);
      setBootstrapStatus((current) => (current === "ready" ? "ready" : "error"));
    }
  }, [apiOnline, applyBootstrap]);

  useEffect(() => {
    let active = true;
    let attempt = 0;
    let retryTimer: number | undefined;

    const loadBootstrap = async () => {
      if (isDemoOwnerMode()) {
        applyBootstrap(demoBootstrap as unknown as Bootstrap);
        setApiOnline(false);
        setBootstrapStatus("ready");
        return;
      }
      const path = ownerToken ? "/owner/bootstrap" : "/bootstrap";
      try {
        const data = await api<Bootstrap>(path);
        if (!active) return;
        applyBootstrap(data);
        setApiOnline(true);
        setBootstrapStatus("ready");
      } catch (error) {
        if (!active) return;
        setApiOnline(false);
        if (attempt < 2) {
          attempt += 1;
          retryTimer = window.setTimeout(() => void loadBootstrap(), attempt * 1500);
          return;
        }
        console.error("Gagal memuat data awal dari API:", error);
        setBootstrapStatus("error");
      }
    };

    void loadBootstrap();
    return () => {
      active = false;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [applyBootstrap]);

  // Customer memantau perubahan owner dari SQLite setiap 5 detik.
  const orderIdsKey = useMemo(
    () => orders.map((order) => order.id).sort().join("|"),
    [orders],
  );
  useEffect(() => {
    if (isDemoOwnerMode()) return;
    if (!apiOnline || !orderIdsKey) return;
    const ids = orderIdsKey.split("|").filter(Boolean);
    let active = true;

    const syncStatuses = async () => {
      await Promise.all(
        ids.map(async (id) => {
          try {
            const data = await api<{ order: Order }>(
              `/orders/${encodeURIComponent(id)}/status`,
            );
            if (!active) return;
            const serverOrder = data.order;
            setOrders((current) =>
              current.map((order) =>
                order.id === serverOrder.id
                  ? {
                      ...order,
                      ...serverOrder,
                      items:
                        serverOrder.items?.length > 0 ? serverOrder.items : order.items,
                    }
                  : order,
              ),
            );
            const stamp = serverOrder.updatedAtMs ?? 0;
            const seen = statusSeen.current[id] ?? 0;
            if (stamp > seen) {
              statusSeen.current = { ...statusSeen.current, [id]: stamp };
              saveLocal("sampaharu.status-seen.v1", statusSeen.current);
              if (serverOrder.ownerUpdate) {
                setStatusNotices((current) => ({
                  ...current,
                  [id]: serverOrder.ownerUpdate ?? "Status pesanan diperbarui owner.",
                }));
              }
            }
          } catch {
            // Pesanan lama atau belum tersedia di API; biarkan data lokal tetap tampil.
          }
        }),
      );
    };

    void syncStatuses();
    const timer = window.setInterval(() => void syncStatuses(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [apiOnline, orderIdsKey]);

  const acknowledgeOrderUpdate = useCallback((id: string) => {
    setStatusNotices((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const getPageContent = useCallback(
    (pathname: string) => {
      const normalized = pathname.startsWith("/owner-demo") ? pathname.replace(/^\/owner-demo/, "/owner") : pathname;
      const exact = pageContents.find((item) => item.pageKey === normalized);
      if (exact) return exact;
      return pageContents.find((item) => {
        if (item.pageKey === "/") return false;
        const prefix = item.pageKey.replace(/:[^/]+$/, "");
        return prefix.length > 1 && normalized.startsWith(prefix);
      });
    },
    [pageContents],
  );

  const runMutation = useCallback(
    async (path: string, init: RequestInit, fallback: () => void) => {
      if (isDemoOwnerMode()) {
        fallback();
        return;
      }
      if (apiOnline) {
        try {
          await api(path, init);
          await refresh();
          return;
        } catch (error) {
          console.error("Mutation API gagal, memakai state lokal:", error);
        }
      }
      fallback();
    },
    [apiOnline, refresh],
  );

  const getProduct = useCallback(
    (id: string) => productList.find((item) => item.id === id),
    [productList],
  );

  const getIngredient = useCallback(
    (id: string) => stock.find((item) => item.id === id),
    [stock],
  );

  const adjustStock = useCallback(
    async (id: string, delta: number) => {
      await runMutation(
        `/ingredients/${encodeURIComponent(id)}`,
        { method: "PUT", body: JSON.stringify({ delta }) },
        () =>
          setStock((current) =>
            current.map((item) =>
              item.id === id ? { ...item, stock: Math.max(0, item.stock + delta) } : item,
            ),
          ),
      );
    },
    [runMutation],
  );

  const recordMovement = useCallback(
    (movement: StockMovement) => {
      // Server sudah mencatat pergerakan stok; ini hanya untuk mode lokal.
      if (apiOnline) return;
      setMovements((current) => [movement, ...current]);
    },
    [apiOnline],
  );

  const updateProduct = useCallback(
    async (id: string, patch: Partial<Product>) => {
      await runMutation(
        `/products/${encodeURIComponent(id)}`,
        { method: "PUT", body: JSON.stringify(patch) },
        () =>
          setProductList((current) =>
            current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
          ),
      );
    },
    [runMutation],
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      await runMutation(
        `/products/${encodeURIComponent(id)}`,
        { method: "DELETE" },
        () => setProductList((current) => current.filter((item) => item.id !== id)),
      );
    },
    [runMutation],
  );

  const updateRecipe = useCallback(
    async (productId: string, items: RecipeItem[]) => {
      await runMutation(
        `/recipes/${encodeURIComponent(productId)}`,
        { method: "PUT", body: JSON.stringify({ items }) },
        () =>
          setRecipeList((current) => {
            const exists = current.some((item) => item.productId === productId);
            return exists
              ? current.map((item) =>
                  item.productId === productId ? { productId, items } : item,
                )
              : [...current, { productId, items }];
          }),
      );
    },
    [runMutation],
  );

  const updateTransactionStatus = useCallback(
    async (id: string, status: Transaction["orderStatus"]) => {
      const rawId = id.replace("#", "");
      await runMutation(
        `/orders/${encodeURIComponent(rawId)}/status`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        () => {
          setTransactionList((current) =>
            current.map((item) =>
              item.id === id
                ? {
                    ...item,
                    orderStatus: status,
                    ownerUpdate: `Status pesanan diubah menjadi ${status}`,
                  }
                : item,
            ),
          );
          setOrders((current) =>
            current.map((order) =>
              order.id === id
                ? {
                    ...order,
                    status,
                    ownerUpdate: `Status pesanan diubah menjadi ${status}`,
                  }
                : order,
            ),
          );
        },
      );
    },
    [runMutation],
  );

  const updateTransactionDetails = useCallback(
    async (id: string, patch: TransactionEditPatch) => {
      const rawId = id.replace("#", "");
      await runMutation(
        `/orders/${encodeURIComponent(rawId)}`,
        { method: "PATCH", body: JSON.stringify(patch) },
        () => {
          const localUpdate = "Perubahan tersimpan di sesi browser ini.";
          setTransactionList((current) =>
            current.map((item) => (item.id === id ? { ...item, ...patch, ownerUpdate: localUpdate } : item)),
          );
          setOrders((current) =>
            current.map((order) =>
              order.id === id
                ? {
                    ...order,
                    ...patch,
                    status: patch.orderStatus,
                    ownerUpdate: localUpdate,
                  }
                : order,
            ),
          );
        },
      );
    },
    [runMutation],
  );

  const updatePOStatus = useCallback(
    async (id: string, status: PurchaseOrder["status"]) => {
      const rawId = id.replace("#", "");
      await runMutation(
        `/purchase-orders/${encodeURIComponent(rawId)}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        () =>
          setPoList((current) =>
            current.map((item) => (item.id === id ? { ...item, status } : item)),
          ),
      );
    },
    [runMutation],
  );

  const addResellerShipment = useCallback(
    async (shipment: Omit<ResellerShipment, "id">) => {
      await runMutation(
        "/reseller-shipments",
        { method: "POST", body: JSON.stringify(shipment) },
        () =>
          setResellerShipments((current) => [
            { ...shipment, id: `#RS-L${Date.now()}` },
            ...current,
          ]),
      );
    },
    [runMutation],
  );

  const saveFlexSettings = useCallback(
    async (values: string[][][]) => {
      await runMutation(
        "/flex-settings",
        { method: "PUT", body: JSON.stringify({ sections: values }) },
        () => setFlexSettings(values.map((section) => section.map((field) => [...field]))),
      );
    },
    [runMutation],
  );

  const updatePageContent = useCallback(
    async (pageKey: string, patch: Partial<PageContent>) => {
      await runMutation(
        "/page-contents",
        { method: "POST", body: JSON.stringify({ pageKey, ...patch }) },
        () =>
          setPageContents((current) => {
            const existing = current.find((item) => item.pageKey === pageKey);
            if (!existing) {
              return [
                ...current,
                { pageKey, title: "", subtitle: "", body: "", ...patch },
              ];
            }
            return current.map((item) =>
              item.pageKey === pageKey ? { ...item, ...patch } : item,
            );
          }),
      );
    },
    [runMutation],
  );

  const addToCart = useCallback((productId: string, qty = 1, options = "Standar") => {
    setCart((current) => {
      const found = current.find(
        (line) => line.productId === productId && line.options === options,
      );
      if (found) {
        return current.map((line) =>
          line === found ? { ...line, qty: line.qty + qty } : line,
        );
      }
      return [...current, { productId, qty, options }];
    });
  }, []);

  const updateQty = useCallback((productId: string, options: string, qty: number) => {
    setCart((current) =>
      current
        .map((line) =>
          line.productId === productId && line.options === options
            ? { ...line, qty: Math.max(0, qty) }
            : line,
        )
        .filter((line) => line.qty > 0),
    );
  }, []);

  const removeLine = useCallback((productId: string, options: string) => {
    setCart((current) =>
      current.filter(
        (line) => !(line.productId === productId && line.options === options),
      ),
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const startDirectOrder = useCallback(
    (productId: string, qty = 1, options = "Standar") => {
      setDirectItem({ productId, qty, options });
    },
    [],
  );

  const clearDirectOrder = useCallback(() => setDirectItem(null), []);

  const cartCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.qty, 0),
    [cart],
  );

  const cartTotal = useMemo(
    () =>
      cart.reduce((sum, line) => {
        const product = productList.find((item) => item.id === line.productId);
        return sum + (product?.price ?? 0) * line.qty;
      }, 0),
    [cart, productList],
  );

  const placeOrder = useCallback(
    async (
      customer: string,
      phone: string,
      payment: string,
      lines?: CartLine[],
      source: OrderSource = "cart",
      note = "",
      pickup = "",
    ) => {
      const items = lines ?? cart;
      if (items.length === 0) throw new Error("Tidak ada produk untuk dipesan.");

      const findPrice = (productId: string) =>
        productList.find((item) => item.id === productId)?.price ?? 0;
      const createdAtMs = Date.now();
      const keterangan = [
        note.trim() ? `Catatan: ${note.trim()}` : "Tidak ada catatan khusus dari customer.",
        pickup.trim() ? `Pengambilan: ${pickup.trim()}` : "",
        "Sumber: Customer Web",
      ]
        .filter(Boolean)
        .join(" • ");

      const localOrder: Order = {
        id: `#TRX-L${createdAtMs.toString().slice(-6)}`,
        customer,
        phone,
        payment,
        items: items.map((line) => {
          const product = productList.find((item) => item.id === line.productId);
          return {
            ...line,
            name: product?.name,
            price: product?.price,
            subtotal: findPrice(line.productId) * line.qty,
          };
        }),
        total: items.reduce(
          (sum, line) => sum + findPrice(line.productId) * line.qty,
          0,
        ),
        status: "Menunggu Pembayaran",
        paymentStatus: "Menunggu",
        createdAt: new Date(createdAtMs).toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAtMs,
        note: keterangan,
        channel: "Customer Web",
      };

      let savedOrder = localOrder;
      try {
        const body = JSON.stringify({
            customer,
            phone,
            payment,
            source: "Customer Web",
            pickup,
            note,
            items: items.map(({ productId, qty, options }) => ({ productId, qty, options })),
          });
        const data = customerToken
          ? await customerApi<{ order: Order }>("/orders", { method: "POST", body })
          : await api<{ order: Order }>("/orders", { method: "POST", body });
        savedOrder = { ...data.order, note: data.order.note || keterangan };
        await refresh();
      } catch (error) {
        console.error("Gagal menyimpan pesanan ke database SQLite:", error);
      }

      setOrders((current) => [
        savedOrder,
        ...current.filter((item) => item.id !== localOrder.id && item.id !== savedOrder.id),
      ]);
      if (source === "direct") setDirectItem(null);
      else setCart([]);
      return savedOrder;
    },
    [cart, productList, refresh],
  );

  const payOrder = useCallback(
    async (id: string) => {
      setOrders((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                paymentStatus: "Lunas",
                status: "Disiapkan Barista",
                paymentReference: `DUMMY-${Date.now().toString().slice(-6)}`,
              }
            : item,
        ),
      );
      try {
        const data = await api<{ order: Order }>(
          `/orders/${encodeURIComponent(id)}/pay`,
          { method: "POST" },
        );
        setOrders((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: data.order.status,
                  paymentStatus: data.order.paymentStatus,
                  paymentReference: data.order.paymentReference,
                  whatsappLink: data.order.whatsappLink,
                }
              : item,
          ),
        );
        await refresh();
      } catch (error) {
        console.error("Gagal mengonfirmasi pembayaran ke database SQLite:", error);
      }
    },
    [refresh],
  );

  const value = useMemo(
    () => ({
      cart,
      directItem,
      orders,
      movements,
      stock,
      productList,
      recipeList,
      transactionList,
      poList,
      resellerShipments,
      pageContents,
      flexSettings,
      statusNotices,
      cartCount,
      cartTotal,
      apiOnline,
      bootstrapStatus,
      whatsappNumber,
      paymentMode,
      refresh,
      getPageContent,
      acknowledgeOrderUpdate,
      addToCart,
      updateQty,
      removeLine,
      clearCart,
      startDirectOrder,
      clearDirectOrder,
      placeOrder,
      payOrder,
      getProduct,
      getIngredient,
      adjustStock,
      recordMovement,
      updateProduct,
      deleteProduct,
      updateRecipe,
      updateTransactionStatus,
      updateTransactionDetails,
      updatePOStatus,
      addResellerShipment,
      saveFlexSettings,
      updatePageContent,
    }),
    [
      cart,
      directItem,
      orders,
      movements,
      stock,
      productList,
      recipeList,
      transactionList,
      poList,
      resellerShipments,
      pageContents,
      flexSettings,
      statusNotices,
      cartCount,
      cartTotal,
      apiOnline,
      bootstrapStatus,
      whatsappNumber,
      paymentMode,
      refresh,
      getPageContent,
      acknowledgeOrderUpdate,
      addToCart,
      updateQty,
      removeLine,
      clearCart,
      startDirectOrder,
      clearDirectOrder,
      placeOrder,
      payOrder,
      getProduct,
      getIngredient,
      adjustStock,
      recordMovement,
      updateProduct,
      deleteProduct,
      updateRecipe,
      updateTransactionStatus,
      updateTransactionDetails,
      updatePOStatus,
      addResellerShipment,
      saveFlexSettings,
      updatePageContent,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}

export const productCount = initialProducts.length;
