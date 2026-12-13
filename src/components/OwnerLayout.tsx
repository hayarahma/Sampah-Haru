import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { getOwnerSession, hasOwnerSession, isDemoOwnerMode, logoutOwner, type OwnerSessionInfo, useApp } from "../context/AppContext";
import { getDefaultPageContent } from "../data/sampleData";
import { PageContentNotice } from "./PageContentNotice";

const navItems = [
  { to: "/owner", label: "Dashboard", icon: "▦", exact: true },
  { to: "/owner/transactions", label: "Riwayat Transaksi", icon: "↔" },
  { to: "/owner/products", label: "Manajemen Produk", icon: "◫" },
  { to: "/owner/recipes", label: "Resep & Komposisi", icon: "❯" },
  { to: "/owner/stock", label: "Stok Bahan Baku", icon: "▤" },
  { to: "/owner/analysis", label: "Analisis Persediaan", icon: "◔" },
  { to: "/owner/purchase-orders", label: "Restock & Reseller", icon: "➜" },
  { to: "/owner/reports", label: "Laporan Penjualan", icon: "▥" },
  { to: "/owner/settings", label: "Pengaturan", icon: "⚙" },
  { to: "/owner/menu-customization", label: "Menu & Opsi", icon: "✦" },
  { to: "/owner/flexible-settings", label: "Pengaturan Fleksibel", icon: "◈" },
  { to: "/owner/accounts", label: "Akun Owner", icon: "👤" },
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
                <span className="sidebar-icon">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="strong">{sessionInfo?.name || sessionInfo?.email || "Owner Sampaharu"}</div>
          <div>{sessionInfo ? (sessionInfo.isMain ? "Main Owner • Sampaharu" : "Owner • Sampaharu") : "Owner Portal"}</div>
          {demoMode && <div className="small muted" style={{ marginTop: 8 }}>Mode demo: data dummy lokal, tidak terhubung ke database produksi.</div>}
          <div style={{ marginTop: 10 }}>
            <Link to="/" className="small">
              ← Buka Customer Version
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
            <Link to={resolveTo("/owner/stock-alert")} className="badge badge-warn">
              2 Peringatan
            </Link>
            <Link to={resolveTo("/owner/transactions")} className="btn btn-primary btn-small">
              Lihat Transaksi
            </Link>
            <Link to={resolveTo("/owner/states")} className="btn btn-small">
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
