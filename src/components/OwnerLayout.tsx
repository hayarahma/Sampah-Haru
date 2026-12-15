import type { ReactNode } from "react";
import { useEffect } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { hasOwnerSession, logoutOwner, useApp } from "../context/AppContext";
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

const navItems: Array<{ to: string; label: string; icon: ReactNode; exact?: boolean }> = [
  { to: "/owner", label: "Dashboard", icon: <IconGrid size={16} />, exact: true },
  { to: "/owner/transactions", label: "Riwayat Transaksi", icon: <IconReceipt size={16} /> },
  { to: "/owner/products", label: "Manajemen Produk", icon: <IconCoffee size={16} /> },
  { to: "/owner/recipes", label: "Resep & Komposisi", icon: <IconFileText size={16} /> },
  { to: "/owner/stock", label: "Stok Bahan Baku", icon: <IconPackage size={16} /> },
  { to: "/owner/analysis", label: "Analisis Persediaan", icon: <IconTrendingUp size={16} /> },
  { to: "/owner/purchase-orders", label: "Restock & Reseller", icon: <IconTruck size={16} /> },
  { to: "/owner/reports", label: "Laporan Penjualan", icon: <IconStore size={16} /> },
  { to: "/owner/settings", label: "Pengaturan", icon: <IconSettings size={16} /> },
  { to: "/owner/menu-customization", label: "Menu & Opsi", icon: <IconSliders size={16} /> },
  { to: "/owner/flexible-settings", label: "Pengaturan Fleksibel", icon: <IconSliders size={16} /> },
  { to: "/owner/accounts", label: "Akun Owner", icon: <IconUsers size={16} /> },
];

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

  useEffect(() => {
    if (hasOwnerSession()) void refresh();
  }, [refresh]);

  if (!hasOwnerSession()) {
    return <Navigate to="/owner/login" replace />;
  }

  const content = getPageContent(location.pathname);
  const fallbackContent = getDefaultPageContent(location.pathname);
  const customTitle =
    content && fallbackContent && content.title !== fallbackContent.title
      ? content.title
      : undefined;
  const customSubtitle = content?.subtitle;
  const title =
    customTitle ??
    pageTitles[location.pathname] ??
    (location.pathname.startsWith("/owner/transaction/")
      ? "Detail Transaksi"
      : "Owner Portal");

  return (
    <div className="owner-shell">
      <aside className="owner-sidebar">
        <div className="sidebar-brand">Sampaharu Coffee</div>
        <div className="sidebar-tag">OWNER PORTAL • v2.0</div>
        <div className="sidebar-label">MENU UTAMA</div>
        <nav className="sidebar-nav">
          {navItems.map((item) => {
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
          <div className="strong">Raka Pratama</div>
          <div>Pemilik Bisnis • Outlet Pusat</div>
          <div style={{ marginTop: 10 }}>
            <Link to="/" className="small nav-icon-link">
              <IconArrowLeft size={14} />
              <span>Buka Customer Version</span>
            </Link>
          </div>
          <div style={{ marginTop: 6 }}>
            <button
              type="button"
              className="small"
              onClick={() => {
                logoutOwner();
                void refresh();
                navigate("/owner/login");
              }}
            >
              Keluar dari Owner
            </button>
          </div>
        </div>
      </aside>

      <div className="owner-main">
        <header className="owner-topbar">
          <div>
            <h2>{title}</h2>
            <div className="small muted">
              {customSubtitle ??
                pageSubtitles[location.pathname] ??
                "Sinkron Customer Version: Aktif"}
            </div>
          </div>
          <div className="row">
            <Link to="/owner/stock-alert" className="badge badge-warn">
              2 Peringatan
            </Link>
            <Link to="/owner/transactions" className="btn btn-primary btn-small">
              Lihat Transaksi
            </Link>
            <Link to="/owner/states" className="btn btn-small">
              States
            </Link>
          </div>
        </header>
        <main className="owner-content">
          <PageContentNotice />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
