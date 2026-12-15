import { Link } from "react-router-dom";
import { IconArrowRight, IconBottle, IconStore } from "../components/icons";

export function WelcomePage() {
  return (
    <div className="welcome-shell">
      <div className="welcome-card">
        <div className="eyebrow">SELAMAT DATANG DI SAMPAHARU COFFEE</div>
        <h1>PILIH CARA ANDA MENIKMATI SAMPAHARU</h1>
        <p className="muted">
          Pesan kopi pocket bottle favoritmu sebagai pelanggan, atau kelola operasional outlet sebagai pemilik.
        </p>
        <div className="role-grid">
          <div className="role-card">
            <div className="role-card-icon">
              <IconBottle size={22} />
            </div>
            <span className="badge badge-neutral">Customer</span>
            <h3>Pesan dengan Mudah</h3>
            <p className="muted small">
              Lihat menu signature, atur suhu & tingkat manis, checkout cepat, dan pantau status racikan.
            </p>
            <Link to="/" className="btn btn-primary">
              <span>Masuk sebagai Customer</span>
              <IconArrowRight size={15} />
            </Link>
          </div>
          <div className="role-card role-card-owner">
            <div className="role-card-icon">
              <IconStore size={22} />
            </div>
            <span className="badge badge-neutral">Owner</span>
            <h3>Kelola Bisnis Outlet</h3>
            <p className="muted small">
              Pantau penjualan, verifikasi QRIS, kelola resep, stok bahan baku, dan riwayat transaksi.
            </p>
            <Link to="/owner/login" className="btn btn-outline-pill">
              <span>Masuk sebagai Owner</span>
              <IconArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
