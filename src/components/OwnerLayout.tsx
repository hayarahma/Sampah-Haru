import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { getOwnerSession, hasOwnerSession, isDemoOwnerMode, logoutOwner, type OwnerSessionInfo, useApp } from "../context/AppContext";
import { getDefaultPageContent } from "../data/sampleData";
import { PageContentNotice } from "./PageContentNotice";
import {
  IconArrowLeft,
  IconCoffee,
  IconFileText,
  IconGrid,
  IconPackage,
  IconReceipt,
  IconSettings,
  IconSliders,
  IconStore,
  IconTrendingUp,
  IconTruck,
  IconUsers,
} from "./icons";

type NavItem = {
  to: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
  permission?: string;
  mainOnly?: boolean;
};

const navItems: NavItem[] = [
  { to: "/owner", label: "Dashboard", icon: <IconGrid size={16} />, exact: true },
  { to: "/owner/transactions", label: "Riwayat Transaksi", icon: <IconReceipt size={16} />, permission: "transactions" },
  { to: "/owner/products", label: "Manajemen Produk", icon: <IconCoffee size={16} />, permission: "products" },
  { to: "/owner/recipes", label: "Resep & Komposisi", icon: <IconFileText size={16} />, permission: "recipes" },
  { to: "/owner/stock", label: "Stok Bahan Baku", icon: <IconPackage size={16} />, permission: "stock" },
  { to: "/owner/analysis", label: "Analisis Persediaan", icon: <IconTrendingUp size={16} />, permission: "analysis" },
  { to: "/owner/purchase-orders", label: "Restock & Reseller", icon: <IconTruck size={16} />, permission: "restock" },
  { to: "/owner/reports", label: "Laporan Penjualan", icon: <IconStore size={16} />, permission: "reports" },
  { to: "/owner/settings", label: "Pengaturan", icon: <IconSettings size={16} />, permission: "settings" },
  { to: "/owner/menu-customization", label: "Menu & Opsi", icon: <IconSliders size={16} />, permission: "menu" },
  { to: "/owner/flexible-settings", label: "Pengaturan Fleksibel", icon: <IconSliders size={16} />, permission: "flexible" },
  { to: "/owner/accounts", label: "Akun Owner", icon: <IconUsers size={16} />, mainOnly: true },
];

const routePermissions: Array<{ prefix: string; permission?: string; mainOnly?: boolean }> = [
  { prefix: "/owner/transactions", permission: "transactions" },
  { prefix: "/owner/transaction/", permission: "transactions" },
  { prefix: "/owner/products", permission: "products" },
  { prefix: "/owner/recipes", permission: "recipes" },
  { prefix: "/owner/stock", permission: "stock" },
  { prefix: "/owner/analysis", permission: "analysis" },
  { prefix: "/owner/purchase-orders", permission: "restock" },
  { prefix: "/owner/restock-reseller", permission: "restock" },
  { prefix: "/owner/reports", permission: "reports" },
  { prefix: "/owner/settings", permission: "settings" },
  { prefix: "/owner/menu-customization", permission: "menu" },
  { prefix: "/owner/flexible-settings", permission: "flexible" },
  { prefix: "/owner/states", mainOnly: true },
  { prefix: "/owner/accounts", mainOnly: true },
];

function requiredRouteAccess(pathname: string) {
  return routePermissions.find((rule) => pathname.startsWith(rule.prefix)) ?? null;
}

const pageTitles: Record<string, string> = {
  "/owner": "Dashboard Pemilik Bisnis",
  "/owner/transactions": "Riwayat Transaksi",
  "/owner/products": "Manajemen Produk",
  "/owner/recipes": "Resep & Komposisi Bahan",
  "/owner/stock": "Manajemen Stok Bahan Baku",
  "/owner/stock-alert": "Detail Peringatan Stok",
  "/owner/stock-history": "Riwayat Perubahan Stok",
  "/owner/analysis": "Analisis Persediaan (EOQ, Safety Stock & ROP)",
  "/owner/analysis-detail": "Detail Perhitungan EOQ",
  "/owner/purchase-orders": "Restock & Reseller",
  "/owner/restock-reseller": "Restock & Reseller",
  "/owner/reports": "Laporan Penjualan & Profitabilitas",
  "/owner/settings": "Pengaturan",
  "/owner/menu-customization": "Manajemen Menu & Opsi",
  "/owner/flexible-settings": "Pengaturan Fleksibel Multi-Owner",
  "/owner/accounts": "Kelola Akun Owner",
  "/owner/states": "State Interaktif",
};

const pageSubtitles: Record<string, string> = {
  "/owner/analysis":
    "Perhitungan kuantitas pemesanan ekonomis, stok pengaman, dan titik pemesanan ulang otomatis",
  "/owner/reports":
    "Analisis omzet, HPP bahan baku, margin laba kotor, dan perbandingan channel penjualan",
};

export function OwnerLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { getPageContent, refresh } = useApp();
  const demoMode = isDemoOwnerMode();
  const [sessionInfo, setSessionInfo] = useState<OwnerSessionInfo | null>(demoMode ? { ok: true, id: "demo-owner", email: "owner.demo@sampaharu.local", name: "Owner Demo", role: "main_owner", isMain: true } : null);
  const [sessionValid, setSessionValid] = useState(demoMode);
  const [checkingSession, setCheckingSession] = useState(!demoMode);
  const base = demoMode ? "/owner-demo" : "/owner";
  const resolveTo = (to: string) => (demoMode ? to.replace(/^\/owner/, "/owner-demo") : to);

  useEffect(() => {
    if (demoMode) {
      setSessionValid(true);
      setCheckingSession(false);
      void refresh();
      return;
    }
    if (!hasOwnerSession()) {
      setSessionValid(false);
      setCheckingSession(false);
      return;
    }
    let active = true;
    setCheckingSession(true);
    void refresh();
    void getOwnerSession()
      .then((info) => {
        if (!active) return;
        setSessionInfo(info);
        setSessionValid(true);
      })
      .catch(() => {
        if (!active) return;
        setSessionValid(false);
        if (!hasOwnerSession()) {
          navigate("/owner/login", { replace: true });
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [demoMode, navigate, refresh]);

  if (!demoMode && checkingSession && hasOwnerSession()) {
    return (
      <div className="owner-shell">
        <div className="owner-main">
          <main className="owner-content">
            <div className="card">
              <p className="muted">Memeriksa sesi Owner...</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!demoMode && (!sessionValid || !hasOwnerSession())) {
    return <Navigate to="/owner/login" replace />;
  }

  const content = getPageContent(location.pathname);
  const fallbackContent = getDefaultPageContent(location.pathname);
  const customTitle =
    content && fallbackContent && content.title !== fallbackContent.title
      ? content.title
      : undefined;
  const customSubtitle = content?.subtitle;
  const normalizedPath = location.pathname.startsWith("/owner-demo") ? location.pathname.replace(/^\/owner-demo/, "/owner") : location.pathname;
  const isMainOwner = demoMode || Boolean(sessionInfo?.isMain);
  const permissions = sessionInfo?.permissions ?? [];
  const canAccess = (permission?: string) =>
    !permission || isMainOwner || permissions.includes(permission);
  const visibleNavItems = navItems.filter(
    (item) => (!item.mainOnly || isMainOwner) && canAccess(item.permission),
  );
  const routeAccess = requiredRouteAccess(normalizedPath);
  const accessDenied =
    !demoMode &&
    Boolean(sessionInfo) &&
    !isMainOwner &&
    Boolean(routeAccess) &&
    (Boolean(routeAccess?.mainOnly) || !permissions.includes(routeAccess?.permission || ""));
  const title =
    customTitle ??
    pageTitles[normalizedPath] ??
    (normalizedPath.startsWith("/owner/transaction/")
      ? "Detail Transaksi"
      : "Owner Portal");

  return (
    <div className="owner-shell">
      <aside className="owner-sidebar">
        <div className="sidebar-brand">Sampaharu Coffee</div>
        <div className="sidebar-tag">{demoMode ? "OWNER DEMO • DUMMY DATA" : "OWNER PORTAL • v2.0"}</div>
        <div className="sidebar-label">MENU UTAMA</div>
        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => {
            const active = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`sidebar-link ${active ? "active" : ""}`}
              >
                <span className="sidebar-icon" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="strong">{sessionInfo?.name || sessionInfo?.email || "Owner Sampaharu"}</div>
          <div>{sessionInfo ? (isMainOwner ? "Main Owner • Sampaharu" : "Staff • Sampaharu") : "Owner Portal"}</div>
          {demoMode && <div className="small muted" style={{ marginTop: 8 }}>Mode demo: data dummy lokal, tidak terhubung ke database produksi.</div>}
          <div style={{ marginTop: 10 }}>
            <Link to="/" className="small nav-icon-link">
              <IconArrowLeft size={14} />
              <span>Buka Customer Version</span>
            </Link>
          </div>
          <div style={{ marginTop: 6 }}>
            {demoMode ? (
              <Link to="/owner/login" className="small">Keluar dari Demo</Link>
            ) : (
              <button
                type="button"
                className="small"
                onClick={() => {
                  void logoutOwner().then(() => {
                    void refresh();
                    navigate("/owner/login");
                  });
                }}
              >
                Keluar dari Owner
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="owner-main">
        <header className="owner-topbar">
          <div>
            <h2>{title}</h2>
            <div className="small muted">
              {demoMode ? "Mode demo: data dummy lokal (tidak pakai database produksi)." : (customSubtitle ?? pageSubtitles[location.pathname] ?? "Sinkron Customer Version: Aktif")}
            </div>
          </div>
          <div className="row">
            {demoMode && <span className="badge badge-info">DUMMY DATA</span>}
            {canAccess("stock") && (
              <Link to={resolveTo("/owner/stock-alert")} className="badge badge-warn">
                2 Peringatan
              </Link>
            )}
            {canAccess("transactions") && (
              <Link to={resolveTo("/owner/transactions")} className="btn btn-primary btn-small">
                Lihat Transaksi
              </Link>
            )}
            {isMainOwner && (
              <Link to={resolveTo("/owner/states")} className="btn btn-small">
                States
              </Link>
            )}
          </div>
        </header>
        <main className="owner-content">
          <PageContentNotice />
          {accessDenied ? (
            <div className="card">
              <span className="eyebrow">Akses Dibatasi</span>
              <h3>Halaman ini khusus Main Owner atau Staff dengan izin terkait</h3>
              <p className="muted" style={{ marginTop: 8 }}>
                Akun Anda tidak memiliki hak akses ke halaman ini. Hubungi Main Owner jika Anda memerlukan akses.
              </p>
              <Link to={resolveTo("/owner")} className="btn btn-primary" style={{ marginTop: 12 }}>
                Kembali ke Dashboard
              </Link>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
}
