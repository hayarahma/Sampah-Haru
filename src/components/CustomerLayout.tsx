import { Link, Outlet } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { whatsappUrl } from "../lib/whatsapp";
import { DripEdge } from "./DripEdge";
import { PageContentNotice } from "./PageContentNotice";

export function CustomerLayout() {
  const { cartCount, whatsappNumber } = useApp();
  const chatHref = whatsappUrl(whatsappNumber, "Halo Sampaharu Coffee, saya ingin bertanya.");

  return (
    <div className="customer-shell">
      <nav className="customer-nav">
        <div className="nav-inner">
          <Link to="/" className="brand-lockup" aria-label="Sampaharu Coffee beranda">
            <span className="brand">Sampaharu Coffee</span>
            <span className="brand-subtitle">HEALTHY AND TASTY</span>
          </Link>
          <div className="nav-links">
            <Link to="/">Beranda</Link>
            <Link to="/#categories">Kategori</Link>
            <Link to="/#menu">Menu</Link>
            <Link to="/pesanan">Pemesanan</Link>
            <Link to="/status">Status Pesanan</Link>
          </div>
          <div className="nav-actions">
            <a href={chatHref} target="_blank" rel="noreferrer" className="nav-text-link">
              WhatsApp
            </a>
            <Link to="/profile" className="nav-text-link">
              Akun
            </Link>
            <Link to="/owner/login" className="nav-text-link muted">
              Owner
            </Link>
            <Link to="/pesanan" className="cart-pill">
              <span aria-hidden="true">🛍</span> Keranjang {cartCount}
            </Link>
          </div>
        </div>
      </nav>

      <main>
        <PageContentNotice />
        <Outlet />
      </main>

      <footer className="customer-footer">
        <DripEdge variant="bottom" className="footer-drip" />
        <div className="container footer-inner">
          <div className="footer-mark" aria-hidden="true">
            ☕
          </div>
          <div className="footer-socials">
            <a href={chatHref} target="_blank" rel="noreferrer">
              WhatsApp • {whatsappNumber}
            </a>
            <Link to="/pesanan">Pemesanan</Link>
            <Link to="/status">Status Pesanan</Link>
          </div>
          <p className="footer-copyright">Copyright © 2026 Sampaharu Coffee. All rights reserved.</p>
          <div className="footer-giant">Sampaharu Coffee</div>
        </div>
      </footer>
    </div>
  );
}
