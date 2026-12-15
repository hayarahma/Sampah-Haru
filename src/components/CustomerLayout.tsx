import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { whatsappUrl } from "../lib/whatsapp";
import { PageContentNotice } from "./PageContentNotice";
import {
  IconArrowRight,
  IconBag,
  IconBottle,
  IconCart,
  IconClock,
  IconClose,
  IconMenu,
  IconPin,
  IconUser,
  IconWhatsapp,
} from "./icons";

export function CustomerLayout() {
  const { cartCount, whatsappNumber } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const chatHref = whatsappUrl(whatsappNumber, "Halo Sampaharu Coffee, saya ingin bertanya.");

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <div className="customer-shell">
      <header className="customer-nav">
        <div className="nav-inner">
          <Link to="/" className="brand-lockup" aria-label="Sampaharu Coffee beranda" onClick={closeMenu}>
            <span className="brand-emblem">
              <img src="/images/sampaharu-logo.png" alt="Logo Sampaharu Coffee" />
            </span>
            <span className="brand-text">
              <span className="brand">SAMPAHARU</span>
              <span className="brand-subtitle">COFFEE</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Navigasi utama">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
              Beranda
            </NavLink>
            <Link to="/#categories">Kategori</Link>
            <Link to="/#menu">Menu</Link>
            <NavLink to="/pesanan" className={({ isActive }) => (isActive ? "active" : "")}>
              Pemesanan
            </NavLink>
            <NavLink to="/status" className={({ isActive }) => (isActive ? "active" : "")}>
              Status
            </NavLink>
          </nav>

          <div className="nav-actions">
            <a href={chatHref} target="_blank" rel="noreferrer" className="nav-text-link nav-icon-link nav-desktop-only">
              <IconWhatsapp size={15} />
              <span>WhatsApp</span>
            </a>
            <NavLink
              to="/profile"
              className={({ isActive }) => `nav-text-link nav-icon-link${isActive ? " active" : ""}`}
            >
              <IconUser size={15} />
              <span>Profil</span>
            </NavLink>
            <Link to="/cart" className="cart-pill" aria-label={`Keranjang belanja, ${cartCount} item`}>
              <IconCart size={15} />
              <span className="cart-pill-label">Keranjang</span>
              <span className="cart-pill-count">{cartCount}</span>
            </Link>
            <button
              type="button"
              className="nav-mobile-toggle"
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <IconClose size={18} /> : <IconMenu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="nav-mobile-drawer">
            <div className="nav-mobile-links">
              <NavLink to="/" end onClick={closeMenu}>
                Beranda
              </NavLink>
              <Link to="/#categories" onClick={closeMenu}>
                Kategori
              </Link>
              <Link to="/#menu" onClick={closeMenu}>
                Menu
              </Link>
              <NavLink to="/pesanan" onClick={closeMenu}>
                Pemesanan
              </NavLink>
              <NavLink to="/status" onClick={closeMenu}>
                Status Pesanan
              </NavLink>
              <NavLink to="/profile" onClick={closeMenu}>
                Profil & Akun
              </NavLink>
            </div>
            <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-primary btn-block" onClick={closeMenu}>
              <IconWhatsapp size={16} />
              <span>Chat WhatsApp Sampaharu</span>
            </a>
          </div>
        )}
      </header>

      <main className="customer-main">
        <Outlet />
      </main>

      <footer className="customer-footer">
        <div className="footer-inner">
          <div className="footer-grid">
            <div className="footer-brand-col">
              <div className="footer-brand-row">
                <span className="footer-brand-mark">
                  <img src="/images/sampaharu-logo.png" alt="Logo Sampaharu Coffee" />
                </span>
                <div>
                  <div className="footer-brand-name">SAMPAHARU COFFEE</div>
                  <div className="footer-brand-sub">FRESH POCKET COFFEE</div>
                </div>
              </div>
              <p className="footer-brand-tagline">
                Kopi rumahan dalam kemasan pocket bottle yang segar, praktis, dan diracik setiap hari untuk menemani aktivitasmu.
              </p>
              <a href={chatHref} target="_blank" rel="noreferrer" className="footer-cta-link">
                <span>Pesan via WhatsApp</span>
                <IconArrowRight size={15} />
              </a>
            </div>

            <div>
              <div className="footer-title">Eksplorasi</div>
              <div className="footer-links">
                <Link to="/#categories">Kategori</Link>
                <Link to="/#menu">Katalog Menu</Link>
                <Link to="/#price-list">Daftar Harga</Link>
                <Link to="/pesanan">Pemesanan</Link>
                <Link to="/status">Lacak Pesanan</Link>
              </div>
            </div>

            <div>
              <div className="footer-title">Kontak</div>
              <div className="footer-links footer-links-icons">
                <span>
                  <IconPin size={14} /> Banyumanik, Semarang
                </span>
                <a href={chatHref} target="_blank" rel="noreferrer">
                  <IconWhatsapp size={14} /> {whatsappNumber}
                </a>
                <span>
                  <IconBag size={14} /> @sampaharu.co
                </span>
              </div>
            </div>

            <div>
              <div className="footer-title">Informasi</div>
              <div className="footer-links footer-links-icons">
                <Link to="/owner/login" className="footer-owner-link">
                  Akses Owner Portal
                </Link>
              </div>
            </div>
          </div>

          <PageContentNotice />

          <div className="footer-bottom">
            <span>© 2026 Sampaharu Coffee. All rights reserved.</span>
            <span>Banyumanik, Semarang • Delivery Only</span>
          </div>
        </div>

        <div className="footer-giant" aria-hidden="true">
          SAMPAHARU COFFEE
        </div>
      </footer>
    </div>
  );
}
